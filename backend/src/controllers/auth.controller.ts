import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import prisma from '../config/prisma.js';
import { env } from '../config/env.js';
import { lockedSeconds, recordFailure, recordSuccess, MAX_FAILS_PER_USER, LOCK_MS } from '../security/loginGuard.js';
import { securityLog } from '../security/securityLog.js';

// Hash tiruan: dipakai saat username tidak ada, agar waktu respons tetap sama
// (penyerang tidak bisa menebak username terdaftar dari lamanya respons).
const DUMMY_HASH = bcrypt.hashSync('tidak-dipakai-' + Math.random(), 10);

const loginSchema = z.object({
  username: z.string().min(1, 'Username wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { username, password } = loginSchema.parse(req.body);
    const normalizedUsername = username.trim().toLowerCase();

    const ip = req.ip || 'unknown';

    // 1) Sedang dikunci? Tolak tanpa memeriksa password sama sekali.
    const wait = lockedSeconds(normalizedUsername, ip);
    if (wait > 0) {
      securityLog('LOGIN_DIKUNCI', { username: normalizedUsername, ip, sisaDetik: wait });
      res.setHeader('Retry-After', String(wait));
      return res.status(429).json({
        success: false,
        message: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(wait / 60)} menit.`,
      });
    }

    const user = await prisma.user.findUnique({
      where: { username: normalizedUsername },
    });

    // 2) Periksa password (selalu menjalankan bcrypt agar waktu respons seragam)
    const isMatch = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.isActive || !isMatch) {
      const r = recordFailure(normalizedUsername, ip);
      securityLog(r.lockedNow ? 'LOGIN_DIKUNCI' : 'LOGIN_GAGAL', {
        username: normalizedUsername,
        ip,
        gagalBerturut: r.userFails,
      });
      if (r.lockedNow) {
        return res.status(429).json({
          success: false,
          message: `Akun dikunci ${LOCK_MS / 60000} menit setelah ${MAX_FAILS_PER_USER} kali login gagal.`,
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Username atau password salah',
      });
    }

    recordSuccess(normalizedUsername);
    securityLog('LOGIN_BERHASIL', { username: user.username, role: user.role, ip });

    const token = jwt.sign(
      {
        userId: user.id,
        username: user.username,
        role: user.role,
        fullName: user.fullName,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
    );

    return res.json({
      success: true,
      message: 'Login berhasil',
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getMe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Tidak terautentikasi' });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        createdAt: true,
      },
    });

    return res.json({
      success: true,
      data: user,
    });
  } catch (error) {
    return next(error);
  }
};

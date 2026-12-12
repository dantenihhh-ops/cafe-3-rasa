import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import prisma from '../config/prisma.js';
import { securityLog } from '../security/securityLog.js';

export interface AuthUserPayload {
  userId: string;
  username: string;
  role: 'KASIR' | 'ADMIN';
  fullName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

/** Wajib login (Kasir atau Admin). Token dikirim di header: Authorization: Bearer <token> */
export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    securityLog('AKSES_DITOLAK', { alasan: 'tanpa token', ip: req.ip, path: req.originalUrl });
    return res.status(401).json({ success: false, message: 'Akses ditolak: silakan login terlebih dahulu' });
  }

  let decoded: string | jwt.JwtPayload;
  try {
    decoded = jwt.verify(authHeader.slice(7), env.jwtSecret);
  } catch {
    securityLog('AKSES_DITOLAK', { alasan: 'token tidak valid', ip: req.ip, path: req.originalUrl });
    return res.status(401).json({ success: false, message: 'Sesi login kadaluarsa atau tidak valid' });
  }
  if (typeof decoded === 'string' || typeof decoded.userId !== 'string' || !decoded.userId) {
    return res.status(401).json({ success: false, message: 'Sesi login kadaluarsa atau tidak valid' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, isActive: true, username: true, role: true, fullName: true },
    });
    if (!user?.isActive) {
      return res.status(401).json({ success: false, message: 'Akun tidak aktif atau tidak ditemukan' });
    }
    req.user = { userId: user.id, username: user.username, role: user.role, fullName: user.fullName };
  } catch (error) {
    return next(error);
  }
  return next();
};

/** Batasi endpoint ke peran tertentu. Admin selalu boleh mengakses endpoint Kasir. */
export const requireRole = (role: 'ADMIN' | 'KASIR') => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Tidak terautentikasi' });
    }
    if (role === 'ADMIN' && req.user.role !== 'ADMIN') {
      securityLog('AKSES_DITOLAK', { alasan: 'bukan admin', username: req.user.username, ip: req.ip, path: req.originalUrl });
      return res.status(403).json({ success: false, message: 'Akses terlarang: khusus Administrator' });
    }
    return next();
  };
};

/** Gabungan praktis */
export const kasirOnly = [authenticate, requireRole('KASIR')];
export const adminOnly = [authenticate, requireRole('ADMIN')];

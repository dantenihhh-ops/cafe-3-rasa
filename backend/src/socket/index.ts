import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';
import { visitKey } from '../utils/visit.js';
import { env } from '../config/env.js';

let io: SocketIOServer | null = null;

export const initSocket = (server: HttpServer, corsOrigin: string = '*'): SocketIOServer => {
  io = new SocketIOServer(server, {
    cors: {
      origin: corsOrigin === '*' ? '*' : corsOrigin.split(','),
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
      credentials: true,
    },
  });

  io.on('connection', (socket: Socket) => {
    console.log(`[Socket.io] Client connected: ${socket.id}`);

    // Meja pelanggan join ke room khusus meja tersebut
    socket.on('join_table', async (visit) => {
      if (!visit || typeof visit.number !== 'string') return;
      const table = await prisma.table.findUnique({ where: { number: visit.number } }).catch(() => null);
      if (table && visit.token === visitKey(table)) socket.join(`visit_${visit.token}`);
    });

    // Kasir / Admin join ke room khusus kasir — wajib mengirim token JWT hasil login
    // Contoh dari client: socket.emit('join_cashier', { token })
    socket.on('join_cashier', (payload?: { token?: string }) => {
      try {
        jwt.verify(String(payload?.token ?? ''), env.jwtSecret);
        socket.join('cashier_room');
        socket.emit('join_cashier_ok');
        console.log(`[Socket.io] Socket ${socket.id} joined cashier_room`);
      } catch {
        socket.emit('join_cashier_error', { message: 'Token tidak valid, silakan login ulang' });
      }
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.io] Client disconnected: ${socket.id}`);
    });
  });

  return io;
};

export const getIO = (): SocketIOServer => {
  if (!io) {
    throw new Error('Socket.io belum diinisialisasi! Panggil initSocket terlebih dahulu.');
  }
  return io;
};

// Helper broadcaster untuk controller
export const emitToCashier = (event: string, payload: unknown) => {
  if (io) {
    io.to('cashier_room').emit(event, payload);
  }
};

export const emitToTable = (tableNumber: string, event: string, payload: unknown) => {
  if (io) {
    void prisma.table.findUnique({ where: { number: tableNumber } }).then(table => {
      if (table) io?.to(`visit_${visitKey(table)}`).emit(event, payload);
    }).catch(() => console.warn('Gagal menyiarkan pembaruan meja'));
  }
};

export const emitToAll = (event: string, payload: unknown) => {
  if (io) {
    io.emit(event, payload);
  }
};

/** Kirim ke room kunjungan tertentu (dipakai saat kunjungan meja baru saja ditutup, mis. pesanan dibatalkan) */
export const emitToVisit = (visitToken: string, event: string, payload: unknown) => {
  if (io) io.to(`visit_${visitToken}`).emit(event, payload);
};

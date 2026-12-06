import { createHmac } from 'node:crypto';
import { Request } from 'express';
import { env } from '../config/env.js';
import { AppError } from './http.js';

type TableVisit = { id: number; number: string; visitVersion: number; createdAt: Date };
export const visitKey = (t: TableVisit) => createHmac('sha256', env.jwtSecret)
  .update(`visit:${t.id}:${t.number}:${t.createdAt.toISOString()}:${t.visitVersion}`).digest('hex');
export function checkVisit(req: Request, table: TableVisit) {
  if (req.get('X-Table-Visit') !== visitKey(table)) throw new AppError(410, 'Kunjungan ini sudah selesai. Pindai kembali QR di meja.');
}

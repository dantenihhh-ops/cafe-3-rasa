import { env } from './config/env.js'; // harus paling atas: memuat .env & validasi
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';

import prisma from './config/prisma.js';
import { initSocket } from './socket/index.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

import authRoutes from './routes/auth.routes.js';
import menuRoutes from './routes/menu.routes.js';
import categoryRoutes from './routes/category.routes.js';
import tableRoutes from './routes/table.routes.js';
import orderRoutes from './routes/order.routes.js';
import requestRoutes from './routes/request.routes.js';
import reviewRoutes from './routes/review.routes.js';
import userRoutes from './routes/user.routes.js';
import reportRoutes from './routes/report.routes.js';
import qrRoutes from './routes/qr.routes.js';
import { rateLimit } from './security/rateLimit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

// Inisialisasi Socket.io
initSocket(server, env.corsOrigin);

// Di hosting, request lewat proxy (LiteSpeed/Apache) -> percayai header X-Forwarded-*
app.set('trust proxy', 1);

// Security & Parsing Middlewares
app.use(helmet({ crossOriginResourcePolicy: false, contentSecurityPolicy: false }));
app.use(
  cors({
    origin: env.corsOrigin === '*' ? '*' : env.corsOrigin.split(',').map((s) => s.trim()),
  })
);
// Upload foto menu butuh batas lebih besar (maks 2 MB file ≈ 2,7 MB base64); endpoint lain tetap kecil
const jsonSmall = express.json({ limit: '100kb' });
const jsonUpload = express.json({ limit: '3mb' });
app.use((req, res, next) =>
  req.method === 'POST' && /^\/api\/menu\/[^/]+\/image$/.test(req.path) ? jsonUpload(req, res, next) : jsonSmall(req, res, next)
);
app.use(express.urlencoded({ extended: true }));

// Sajikan Website Pelanggan (tigarasa-web) langsung dari server backend
// (dari src/ saat dev maupun dist/ saat production, keduanya 2 tingkat di bawah root repo)
const webDistPath = path.resolve(__dirname, '../../tigarasa-web');
app.use(express.static(webDistPath));

// Health Check: benar-benar mengecek koneksi database
app.get('/api/health', async (_req: Request, res: Response) => {
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      app: 'Cafe 3 Rasa Backend API & WebSocket Server',
      database: 'connected',
      dbLatencyMs: Date.now() - startedAt,
      taxRatePercent: env.taxRatePercent,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[Health] Database tidak terhubung:', err instanceof Error ? err.message : err);
    res.status(503).json({
      status: 'error',
      database: 'disconnected',
      message: 'Server berjalan, tetapi database tidak dapat dihubungi. Cek DATABASE_URL di .env',
      timestamp: new Date().toISOString(),
    });
  }
});

// Mount Routes
// Rate limit endpoint publik (hanya permintaan yang mengubah data)
app.use('/api/auth/login', rateLimit({ name: 'login', max: 30, windowMs: 15 * 60 * 1000 }));
app.use('/api/orders', rateLimit({ name: 'orders', max: 30, windowMs: 60 * 1000 }));
app.use('/api/requests', rateLimit({ name: 'requests', max: 10, windowMs: 60 * 1000 }));
app.use('/api/reviews', rateLimit({ name: 'reviews', max: 5, windowMs: 60 * 1000 }));

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/tables', tableRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/users', userRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/qr', qrRoutes);

// Endpoint API yang tidak ada -> 404 JSON
app.use('/api', notFoundHandler);

// Global Error Handler
app.use(errorHandler);

server.listen(env.port, async () => {
  if (typeof env.port === 'number') {
    console.log(`[Cafe 3 Rasa] Server aktif di http://localhost:${env.port}`);
    console.log(`[Website E-Menu] Buka di browser: http://localhost:${env.port}/?meja=04`);
  } else {
    console.log('[Cafe 3 Rasa] Server aktif (mode hosting)');
  }
  console.log(`[Socket.io] WebSocket siap menerima koneksi real-time`);
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('[Database] Terhubung ke database MySQL');
  } catch (err) {
    console.error('[Database] GAGAL terhubung. Cek DATABASE_URL di backend/.env');
    console.error('          ', err instanceof Error ? err.message.split('\n').slice(-2).join(' ') : err);
  }
});

// Tutup koneksi database dengan rapi saat server dimatikan (Ctrl+C)
const shutdown = async () => {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

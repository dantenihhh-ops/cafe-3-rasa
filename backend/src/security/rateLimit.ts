import { Request, Response, NextFunction } from 'express';
import { securityLog } from './securityLog.js';

/**
 * Rate limit sederhana per alamat IP (jendela tetap), tanpa library tambahan.
 * Dipakai untuk endpoint publik (pesan, rating, bantuan) agar tidak bisa di-spam.
 */
export function rateLimit(opts: { name: string; max: number; windowMs: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, Math.max(opts.windowMs, 60_000)).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    // Hanya batasi permintaan yang mengubah data; GET (melihat menu/status) bebas
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const ip = req.ip || 'unknown';
    const now = Date.now();
    let h = hits.get(ip);
    if (!h || h.resetAt <= now) {
      h = { count: 0, resetAt: now + opts.windowMs };
      hits.set(ip, h);
    }
    h.count++;
    if (h.count > opts.max) {
      const retry = Math.ceil((h.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retry));
      if (h.count === opts.max + 1) securityLog('RATE_LIMIT', { ip, endpoint: opts.name, path: req.originalUrl });
      return res.status(429).json({
        success: false,
        message: `Terlalu banyak permintaan. Coba lagi dalam ${retry} detik.`,
      });
    }
    return next();
  };
}

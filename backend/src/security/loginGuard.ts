/**
 * Pembatas percobaan login (kontrol SR untuk eksperimen E2 brute force).
 *
 * Aturan:
 *  - Per username: 5 kali gagal berturut-turut  → akun dikunci 15 menit.
 *  - Per alamat IP: 20 kali gagal dalam 15 menit → IP diblokir 15 menit
 *    (mencegah penyerang mencoba banyak username dari satu tempat).
 *  - Login berhasil mereset penghitung username tersebut.
 *
 * Disimpan di memori proses (cukup untuk 1 server Node). Jika server di-restart,
 * penghitung kembali ke nol — dicatat sebagai risiko residual di laporan.
 */
export const MAX_FAILS_PER_USER = 5;
export const MAX_FAILS_PER_IP = 20;
export const LOCK_MS = 15 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;

type Counter = { fails: number; firstFailAt: number; lockedUntil: number };
const byUser = new Map<string, Counter>();
const byIp = new Map<string, Counter>();

function get(map: Map<string, Counter>, key: string, now: number): Counter {
  let c = map.get(key);
  // Jendela waktu habis & tidak sedang terkunci → mulai dari nol
  if (c && c.lockedUntil <= now && now - c.firstFailAt > WINDOW_MS) {
    map.delete(key);
    c = undefined;
  }
  if (!c) {
    c = { fails: 0, firstFailAt: now, lockedUntil: 0 };
    map.set(key, c);
  }
  return c;
}

/** Sisa waktu kunci (detik) jika username atau IP sedang dikunci, selain itu 0 */
export function lockedSeconds(username: string, ip: string, now = Date.now()): number {
  const u = byUser.get(username);
  const i = byIp.get(ip);
  const until = Math.max(u?.lockedUntil ?? 0, i?.lockedUntil ?? 0);
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

/** Catat login gagal. Mengembalikan info apakah sekarang menjadi terkunci. */
export function recordFailure(username: string, ip: string, now = Date.now()) {
  const u = get(byUser, username, now);
  const i = get(byIp, ip, now);
  u.fails++;
  i.fails++;
  let lockedNow = false;
  if (u.fails >= MAX_FAILS_PER_USER && u.lockedUntil <= now) {
    u.lockedUntil = now + LOCK_MS;
    lockedNow = true;
  }
  if (i.fails >= MAX_FAILS_PER_IP && i.lockedUntil <= now) {
    i.lockedUntil = now + LOCK_MS;
    lockedNow = true;
  }
  return { userFails: u.fails, ipFails: i.fails, lockedNow, remaining: Math.max(0, MAX_FAILS_PER_USER - u.fails) };
}

/** Login berhasil → hapus penghitung username */
export function recordSuccess(username: string) {
  byUser.delete(username);
}

/** Bersihkan entri lama tiap 10 menit agar memori tidak terus bertambah */
setInterval(() => {
  const now = Date.now();
  for (const map of [byUser, byIp]) {
    for (const [k, c] of map) {
      if (c.lockedUntil <= now && now - c.firstFailAt > WINDOW_MS) map.delete(k);
    }
  }
}, 10 * 60 * 1000).unref();

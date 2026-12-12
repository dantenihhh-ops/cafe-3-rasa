/**
 * Log keamanan sederhana (kontrol "Deteksi").
 * Ditulis ke stderr dalam format JSON satu baris, sehingga di hosting cPanel
 * otomatis masuk ke file stderr.log dan bisa dicari dengan: grep '"SECURITY"' stderr.log
 * Password, token, dan data sensitif lain TIDAK PERNAH dicatat.
 */
export type SecurityEvent =
  | 'LOGIN_GAGAL'
  | 'LOGIN_DIKUNCI'
  | 'LOGIN_BERHASIL'
  | 'AKSES_DITOLAK'
  | 'RATE_LIMIT';

export function securityLog(event: SecurityEvent, detail: Record<string, unknown>) {
  const entry = { tag: 'SECURITY', time: new Date().toISOString(), event, ...detail };
  console.warn(JSON.stringify(entry));
}

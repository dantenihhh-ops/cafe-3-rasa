package com.cafe3rasa.kasir.data

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Pemegang SharedPreferences. Wajib di-init sekali di MainActivity.onCreate:
 *     AndroidStorage.init(applicationContext)
 *
 * KEAMANAN (kontrol penyimpanan, MASVS-STORAGE / checklist #11):
 * setiap nilai disimpan TERENKRIPSI dengan AES-256-GCM. Kuncinya dibuat dan disimpan
 * di Android Keystore (perangkat keras HP), tidak bisa dibaca aplikasi lain
 * maupun lewat `adb run-as`. Isi file shared_prefs hanya berupa teks acak "enc1:...".
 */
object AndroidStorage {
    private const val PREFS_NAME = "cafe3rasa_session"
    internal var prefs: SharedPreferences? = null
        private set

    fun init(context: Context) {
        if (prefs == null) {
            prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        }
    }
}

/** Enkripsi AES-GCM dengan kunci dari Android Keystore */
private object SecureBox {
    private const val KEY_ALIAS = "cafe3rasa_storage_key"
    private const val PREFIX = "enc1:"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return gen.generateKey()
    }

    fun isEncrypted(value: String) = value.startsWith(PREFIX)

    fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val iv = cipher.iv
        val data = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return PREFIX + Base64.encodeToString(iv + data, Base64.NO_WRAP)
    }

    fun decrypt(stored: String): String? = runCatching {
        val bytes = Base64.decode(stored.removePrefix(PREFIX), Base64.NO_WRAP)
        val iv = bytes.copyOfRange(0, 12)
        val data = bytes.copyOfRange(12, bytes.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv))
        String(cipher.doFinal(data), Charsets.UTF_8)
    }.getOrNull()
}

actual fun storageGet(key: String): String? {
    val raw = AndroidStorage.prefs?.getString(key, null) ?: return null
    if (SecureBox.isEncrypted(raw)) {
        // Gagal didekripsi (mis. kunci Keystore hilang) → anggap kosong, pengguna login ulang
        return SecureBox.decrypt(raw) ?: run { storagePut(key, null); null }
    }
    // Data lama (versi sebelum enkripsi) → langsung dienkripsi ulang lalu dipakai
    storagePut(key, raw)
    return raw
}

actual fun storagePut(key: String, value: String?) {
    val editor = AndroidStorage.prefs?.edit() ?: return
    if (value == null) {
        editor.remove(key)
    } else {
        val encrypted = runCatching { SecureBox.encrypt(value) }.getOrNull()
        // Jika Keystore gagal (sangat jarang), jangan simpan data sensitif dalam bentuk polos
        if (encrypted == null) editor.remove(key) else editor.putString(key, encrypted)
    }
    editor.apply()
}

// Di HP asli alamat laptop berbeda-beda (tergantung hotspot/WiFi),
// sehingga dikosongkan dan wajib diatur sekali dari layar login.
actual val defaultServerUrl: String = ""

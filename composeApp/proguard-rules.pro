# ═══ Aturan R8 untuk build rilis Kasir Cafe 3 Rasa ═══════════════════════════
# Kode aplikasi tetap diacak; yang dipertahankan hanya bagian yang dibutuhkan
# library saat runtime (serialisasi JSON, Socket.IO, OkHttp).

# Hapus log debug dari build rilis
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}

# ── kotlinx.serialization (DTO API) ──
-keepattributes *Annotation*, InnerClasses, Signature, EnclosingMethod
-keepclassmembers @kotlinx.serialization.Serializable class com.cafe3rasa.kasir.** {
    *** Companion;
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.cafe3rasa.kasir.**$$serializer { *; }
-keepclasseswithmembers class com.cafe3rasa.kasir.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# ── Socket.IO / Engine.IO / org.json ──
-keep class io.socket.** { *; }
-dontwarn io.socket.**
-keep class org.json.** { *; }

# ── OkHttp / Ktor / coroutines (opsional di Android) ──
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-dontwarn org.slf4j.**
-dontwarn java.lang.management.**
-dontwarn javax.naming.**
-dontwarn io.ktor.utils.io.jvm.nio.**

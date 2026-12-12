package com.cafe3rasa.kasir.data

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import javax.sound.sampled.AudioFormat
import javax.sound.sampled.AudioSystem
import kotlin.concurrent.thread
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

@Composable
actual fun rememberAlertSound(): () -> Unit = remember { { playDingDong() } }

/** Nada "ding-dong" 2x, dibuat langsung (tanpa file suara), diputar di thread terpisah */
private fun playDingDong() {
    thread(isDaemon = true) {
        runCatching {
            val rate = 44_100f
            val notes = listOf(880.0, 659.25, 880.0, 659.25)
            val noteLen = (rate * 0.32).toInt()
            val data = ByteArray(notes.size * noteLen * 2)
            notes.forEachIndexed { n, freq ->
                for (i in 0 until noteLen) {
                    val t = i / rate
                    val v = sin(2 * PI * freq * t) * exp(-4.0 * t) * 0.5
                    val s = (v * Short.MAX_VALUE).toInt()
                    val idx = (n * noteLen + i) * 2
                    data[idx] = (s and 0xFF).toByte()
                    data[idx + 1] = ((s shr 8) and 0xFF).toByte()
                }
            }
            val format = AudioFormat(rate, 16, 1, true, false)
            AudioSystem.getSourceDataLine(format).use { line ->
                line.open(format)
                line.start()
                line.write(data, 0, data.size)
                line.drain()
            }
        }
    }
}

package com.cafe3rasa.kasir.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cafe3rasa.kasir.theme.KasirColors
import kotlinx.coroutines.delay

/**
 * Snackbar dengan warna yang jelas: latar navy gelap + teks putih.
 * Dipakai di Dashboard Kasir & Panel Admin.
 */
@Composable
fun AppSnackbarHost(hostState: SnackbarHostState, modifier: Modifier = Modifier) {
    SnackbarHost(hostState, modifier) { data ->
        // Teks diberi warna putih secara langsung: tema aplikasi memberi warna gelap
        // pada gaya teks bawaan, sehingga contentColor saja tidak cukup.
        Snackbar(
            shape = RoundedCornerShape(10.dp),
            containerColor = KasirColors.PrimaryDarkNavy,
            contentColor = Color.White
        ) {
            Text(
                data.visuals.message,
                color = Color.White,
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium
            )
        }
    }
}

/** Jenis notifikasi atas */
enum class TopAlertType { PESANAN_BARU, BANTUAN }

/** Isi notifikasi atas (id unik agar notifikasi yang sama tetap muncul lagi) */
data class TopAlert(val id: Long, val type: TopAlertType, val title: String, val subtitle: String)

/**
 * Notifikasi yang turun dari atas layar (± 5 detik) lalu naik kembali.
 * Ketuk untuk menutup lebih cepat; [onClick] opsional untuk membuka meja terkait.
 */
@Composable
fun TopAlertBanner(
    alert: TopAlert?,
    modifier: Modifier = Modifier,
    durationMillis: Long = 5_000,
    onClick: (TopAlert) -> Unit = {}
) {
    var visible by remember { mutableStateOf(false) }
    var shown by remember { mutableStateOf<TopAlert?>(null) }

    LaunchedEffect(alert?.id) {
        if (alert == null) return@LaunchedEffect
        shown = alert
        visible = true
        delay(durationMillis)
        visible = false
    }

    AnimatedVisibility(
        visible = visible,
        modifier = modifier,
        enter = slideInVertically(tween(320)) { -it } + fadeIn(tween(220)),
        exit = slideOutVertically(tween(320)) { -it } + fadeOut(tween(260))
    ) {
        val a = shown ?: return@AnimatedVisibility
        val accent = if (a.type == TopAlertType.PESANAN_BARU) KasirColors.AccentRust else KasirColors.PrimaryTeal
        Row(
            Modifier
                .padding(horizontal = 12.dp, vertical = 8.dp)
                .widthIn(max = 520.dp)
                .fillMaxWidth()
                .shadow(10.dp, RoundedCornerShape(14.dp))
                .background(KasirColors.PrimaryDarkNavy, RoundedCornerShape(14.dp))
                .clickable { visible = false; onClick(a) }
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(Modifier.size(38.dp).background(accent, CircleShape), contentAlignment = Alignment.Center) {
                Icon(
                    if (a.type == TopAlertType.PESANAN_BARU) Icons.Default.NotificationsActive else Icons.Default.SupportAgent,
                    null, tint = Color.White, modifier = Modifier.size(20.dp)
                )
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(a.title, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(a.subtitle, color = Color.White.copy(alpha = 0.8f), fontSize = 12.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

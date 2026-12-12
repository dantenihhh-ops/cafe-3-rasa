package com.cafe3rasa.kasir.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.cafe3rasa.kasir.ui.tourTarget
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cafe3rasa.kasir.state.formatRupiah
import com.cafe3rasa.kasir.theme.KasirColors
import com.cafe3rasa.kasir.theme.KasirTypography

@Composable
fun PaymentSummaryBar(
    tableNumber: String,
    itemCount: Int,
    totalRupiah: Long,
    status: String,
    enabled: Boolean,
    onReview: () -> Unit,
    modifier: Modifier = Modifier
) {
    BoxWithConstraints(modifier = modifier.fillMaxWidth()) {
        val isCompact = maxWidth < 480.dp

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(KasirColors.Surface)
                .border(1.dp, KasirColors.Border)
                .padding(horizontal = if (isCompact) 12.dp else 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Left: Item count & Total
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text("Meja $tableNumber · $itemCount porsi", style = KasirTypography.bodySmall, color = KasirColors.TextPrimary)
                Text(
                    text = formatRupiah(totalRupiah),
                    style = KasirTypography.headlineMedium.copy(
                        fontSize = if (isCompact) 15.sp else 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = KasirColors.TextPrimary
                    )
                )
                Text(status, style = KasirTypography.bodySmall, color = KasirColors.TextSecondary)
            }

            // Right: Konfirmasi Button
            Box(
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (enabled) KasirColors.AccentRust else KasirColors.Background)
                    .clickable(enabled = enabled, role = androidx.compose.ui.semantics.Role.Button, onClick = onReview)
                    .padding(horizontal = if (isCompact) 16.dp else 24.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Tinjau pembayaran",
                    modifier = Modifier.tourTarget("pay"),
                    style = KasirTypography.titleMedium.copy(
                        fontSize = if (isCompact) 13.sp else 14.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (enabled) KasirColors.TextWhite else KasirColors.TextMuted
                    )
                )
            }
        }
    }
}

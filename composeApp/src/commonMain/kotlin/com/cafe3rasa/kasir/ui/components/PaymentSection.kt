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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cafe3rasa.kasir.state.formatRupiah
import com.cafe3rasa.kasir.theme.KasirColors
import com.cafe3rasa.kasir.theme.KasirTypography

@Composable
fun PaymentSummaryBar(
    itemCount: Int,
    totalRupiah: Long,
    paymentMethod: String,
    enabled: Boolean,
    onConfirm: () -> Unit,
    modifier: Modifier = Modifier
) {
    BoxWithConstraints(modifier = modifier.fillMaxWidth()) {
        val isCompact = maxWidth < 480.dp

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(if (isCompact) 62.dp else 68.dp)
                .background(KasirColors.Surface)
                .border(1.dp, KasirColors.Border)
                .padding(horizontal = if (isCompact) 12.dp else 16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Left: Item count & Total
            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    text = "$itemCount item • ${formatRupiah(totalRupiah)}",
                    style = KasirTypography.headlineMedium.copy(
                        fontSize = if (isCompact) 15.sp else 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = KasirColors.TextPrimary
                    )
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "Metode: ",
                        style = KasirTypography.bodySmall.copy(
                            fontSize = if (isCompact) 10.5.sp else 11.sp,
                            color = KasirColors.TextMuted
                        )
                    )
                    Text(
                        text = paymentMethod,
                        style = KasirTypography.bodySmall.copy(
                            fontSize = if (isCompact) 10.5.sp else 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = KasirColors.TextPrimary
                        )
                    )
                }
            }

            // Right: Konfirmasi Button
            Box(
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(if (enabled) KasirColors.AccentRust else KasirColors.Background)
                    .clickable(enabled = enabled, onClick = onConfirm)
                    .padding(horizontal = if (isCompact) 16.dp else 24.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Catat bayar",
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

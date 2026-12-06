package com.cafe3rasa.kasir.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.cafe3rasa.kasir.model.PaymentMethod
import com.cafe3rasa.kasir.state.CashierDashboardState
import com.cafe3rasa.kasir.state.formatRupiah
import com.cafe3rasa.kasir.theme.KasirColors
import com.cafe3rasa.kasir.theme.KasirTypography

@Composable
fun RecordPaymentDialog(state: CashierDashboardState) {
    val order = state.paymentDraft ?: return
    val checking = state.paymentNeedsCheck
    val arrival = remember(order.id) { Animatable(0f) }
    LaunchedEffect(arrival) { arrival.animateTo(1f, tween(180)) }

    Dialog(
        onDismissRequest = state::closePayment,
        properties = DialogProperties(dismissOnClickOutside = false, usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)
                .widthIn(max = 440.dp).fillMaxWidth().graphicsLayer {
                    alpha = arrival.value
                    translationY = 8.dp.toPx() * (1f - arrival.value)
                },
            shape = RoundedCornerShape(16.dp),
            color = KasirColors.Surface,
            contentColor = KasirColors.TextPrimary,
            border = BorderStroke(1.dp, KasirColors.BorderLight)
        ) {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.size(44.dp).background(KasirColors.MintSoft, RoundedCornerShape(10.dp)), contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.ReceiptLong, contentDescription = null, tint = KasirColors.PrimaryTeal)
                    }
                    Column {
                        Text("Pembayaran Meja ${order.tableNumber}", style = KasirTypography.headlineLarge, color = KasirColors.PrimaryDarkNavy)
                        Text(order.orderNumber, style = KasirTypography.bodyMedium)
                    }
                }

                val receiptShape = RoundedCornerShape(12.dp)
                Column(
                    Modifier.fillMaxWidth().background(KasirColors.SurfaceLight, receiptShape)
                        .border(1.dp, KasirColors.BorderLight, receiptShape).padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text("Total tagihan", style = KasirTypography.bodyMedium)
                    Text(formatRupiah(order.total), style = KasirTypography.headlineLarge.copy(fontSize = 28.sp, lineHeight = 34.sp), color = KasirColors.PrimaryDarkNavy)
                    Text("${order.itemCount} porsi", style = KasirTypography.bodyMedium)
                }

                if (!checking) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Metode pembayaran", style = KasirTypography.titleMedium)
                        Text("Pilih metode setelah uang diterima.", style = KasirTypography.bodyMedium)
                        Row(Modifier.selectableGroup(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            PaymentMethodCard("Tunai", Icons.Default.Payments, state.paymentChoice == PaymentMethod.CASH, !state.isBusy,
                                Modifier.weight(1f)) { state.choosePayment(PaymentMethod.CASH) }
                            PaymentMethodCard("Transfer", Icons.Default.AccountBalance, state.paymentChoice == PaymentMethod.TRANSFER, !state.isBusy,
                                Modifier.weight(1f)) { state.choosePayment(PaymentMethod.TRANSFER) }
                        }
                    }
                }

                state.paymentNotice?.let {
                    Text(it, Modifier.fillMaxWidth().background(KasirColors.PeachSoft, RoundedCornerShape(8.dp)).padding(12.dp),
                        style = KasirTypography.bodyLarge, color = KasirColors.PrimaryDarkNavy)
                }

                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                    val shape = RoundedCornerShape(9.dp)
                    if (!checking) OutlinedButton(
                        onClick = state::closePayment, enabled = !state.isBusy, shape = shape,
                        modifier = Modifier.heightIn(min = 48.dp), border = BorderStroke(1.dp, KasirColors.BorderLight),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = KasirColors.PrimaryDarkNavy),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) { Text("Batal", style = KasirTypography.labelLarge) }
                    Button(
                        onClick = { state.resolvePayment(checking) },
                        enabled = !state.isBusy && (checking || state.paymentChoice != null),
                        shape = shape, modifier = Modifier.heightIn(min = 48.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = KasirColors.AccentRust, contentColor = KasirColors.TextWhite,
                            disabledContainerColor = KasirColors.SurfaceLight, disabledContentColor = KasirColors.TextMuted
                        ),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                    ) {
                        Text(when {
                            state.isBusy && checking -> "Memeriksa…"
                            state.isBusy -> "Mencatat…"
                            checking -> "Periksa pembayaran"
                            else -> "Catat pembayaran"
                        }, style = KasirTypography.labelLarge)
                    }
                }
            }
        }
    }
}

@Composable
private fun PaymentMethodCard(
    label: String, icon: ImageVector, selected: Boolean, enabled: Boolean, modifier: Modifier, onClick: () -> Unit
) {
    val background by animateColorAsState(if (selected) KasirColors.SelectedTableBg else KasirColors.Background, tween(150))
    val border by animateColorAsState(if (selected) KasirColors.PrimaryTeal else KasirColors.BorderLight, tween(150))
    val check by animateFloatAsState(if (selected) 1f else 0f, tween(140))
    val shape = RoundedCornerShape(10.dp)
    Column(
        modifier.clip(shape).background(background).border(BorderStroke(1.dp, border), shape)
            .selectable(selected, enabled = enabled, role = Role.RadioButton, onClick = onClick)
            .heightIn(min = 72.dp).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, contentDescription = null, tint = KasirColors.PrimaryTeal, modifier = Modifier.size(20.dp))
            Box(Modifier.size(20.dp), contentAlignment = Alignment.Center) {
                Icon(Icons.Default.Check, contentDescription = null, tint = KasirColors.PrimaryDarkNavy,
                    modifier = Modifier.size(18.dp).graphicsLayer {
                        alpha = check
                        scaleX = 0.8f + 0.2f * check
                        scaleY = scaleX
                    })
            }
        }
        Text(label, style = KasirTypography.titleSmall, color = KasirColors.PrimaryDarkNavy)
    }
}

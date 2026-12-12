package com.cafe3rasa.kasir.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.cafe3rasa.kasir.ui.tourTarget
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.cafe3rasa.kasir.data.OrderSubmissionDto
import com.cafe3rasa.kasir.state.CashierDashboardState
import com.cafe3rasa.kasir.theme.KasirColors
import com.cafe3rasa.kasir.theme.KasirTypography
import kotlinx.coroutines.delay
import kotlinx.datetime.Clock

@Composable
fun KitchenSubmissions(state: CashierDashboardState) {
    val order = state.selectedOrder ?: return
    if (order.submissions.isEmpty()) return
    val pendingCount = order.submissions.count { it.confirmedAt == null }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Kiriman untuk dapur · Meja ${order.tableNumber}", Modifier.semantics { heading() }, style = KasirTypography.titleLarge)
        if (pendingCount > 0) Text("$pendingCount kiriman menunggu konfirmasi", style = KasirTypography.bodyMedium)
        order.submissions.sortedBy { it.confirmedAt != null }.forEach { submission ->
            key(submission.id) {
                KitchenSubmissionCard(submission) { state.openSubmission(order.id, submission.id) }
            }
        }
    }
}

private val OrderSubmissionDto.kindLabel get() = if (isAddOn) "Tambahan pesanan" else "Pesanan pertama"
private val OrderSubmissionDto.portions get() = items.sumOf { it.quantity }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun KitchenSubmissionCard(submission: OrderSubmissionDto, onReview: () -> Unit) {
    val pending = submission.confirmedAt == null
    Surface(
        modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(12.dp),
        color = if (pending) KasirColors.PeachSoft else KasirColors.Surface,
        contentColor = KasirColors.PrimaryDarkNavy,
        border = BorderStroke(1.dp, if (pending) KasirColors.AccentRust else KasirColors.BorderLight)
    ) {
        FlowRow(
            Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(Modifier.align(Alignment.CenterVertically).padding(end = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    if (pending) Icons.Default.Restaurant else Icons.Default.CheckCircle,
                    contentDescription = null, tint = if (pending) KasirColors.PrimaryDarkNavy else KasirColors.PrimaryTeal
                )
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("${submission.kindLabel} · ${submission.portions} porsi", style = KasirTypography.titleMedium)
                    Text(if (pending) "Menunggu konfirmasi" else "Dikonfirmasi", style = KasirTypography.bodyMedium)
                }
            }
            if (pending) KitchenPrimaryButton("Tinjau kiriman", modifier = Modifier.align(Alignment.CenterVertically).tourTarget("review"), onClick = onReview)
        }
    }
}

@Composable
private fun KitchenPrimaryButton(label: String, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit) {
    Button(
        onClick = onClick, enabled = enabled, shape = RoundedCornerShape(9.dp),
        modifier = modifier.heightIn(min = 48.dp),
        colors = ButtonDefaults.buttonColors(containerColor = KasirColors.PrimaryDarkNavy, contentColor = KasirColors.TextWhite),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
    ) { Text(label, style = KasirTypography.labelLarge) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun KitchenReviewDialog(tableNumber: String, submission: OrderSubmissionDto, busy: Boolean, onBack: () -> Unit, onConfirm: () -> Unit) {
    val arrival = remember(submission.id) { Animatable(0f) }
    LaunchedEffect(arrival) { arrival.animateTo(1f, tween(180)) }
    Dialog(onDismissRequest = onBack, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp).widthIn(max = 440.dp).fillMaxWidth()
                .graphicsLayer { alpha = arrival.value; translationY = 8.dp.toPx() * (1f - arrival.value) },
            shape = RoundedCornerShape(16.dp), color = KasirColors.Surface, contentColor = KasirColors.TextPrimary,
            border = BorderStroke(1.dp, KasirColors.BorderLight)
        ) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Tinjau kiriman · Meja $tableNumber", Modifier.semantics { heading() }, style = KasirTypography.headlineLarge, color = KasirColors.PrimaryDarkNavy)
                    Text("${submission.kindLabel} · ${submission.portions} porsi", style = KasirTypography.bodyLarge)
                    Text("Konfirmasi hanya berlaku untuk kiriman ini.", style = KasirTypography.bodyMedium)
                }
                if (submission.items.isEmpty()) Text("Tidak ada item tersisa dalam kiriman ini.", style = KasirTypography.bodyMedium)
                submission.items.forEach { item ->
                    Row(
                        Modifier.fillMaxWidth().background(KasirColors.SurfaceLight, RoundedCornerShape(10.dp)).padding(12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text("${item.quantity}×", Modifier.background(KasirColors.MintSoft, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 3.dp),
                            style = KasirTypography.labelLarge, color = KasirColors.PrimaryDarkNavy)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(item.name, style = KasirTypography.titleMedium)
                            item.note?.takeIf { it.isNotBlank() }?.let { Text("Catatan: $it", style = KasirTypography.bodyMedium) }
                        }
                    }
                }
                submission.customerNotes?.takeIf { it.isNotBlank() }?.let {
                    Text("Catatan kiriman: $it", Modifier.fillMaxWidth().background(KasirColors.PeachSoft, RoundedCornerShape(8.dp)).padding(12.dp), style = KasirTypography.bodyLarge)
                }
                FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(
                        onClick = onBack, modifier = Modifier.heightIn(min = 48.dp), shape = RoundedCornerShape(9.dp),
                        border = BorderStroke(1.dp, KasirColors.BorderLight),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = KasirColors.PrimaryDarkNavy)
                    ) { Text("Kembali", style = KasirTypography.labelLarge) }
                    KitchenPrimaryButton("Konfirmasi kiriman", enabled = !busy, onClick = onConfirm)
                }
            }
        }
    }
}

@Composable
fun CashierActionQueue(state: CashierDashboardState) {
    val actions = state.cashierActions
    var now by remember { mutableStateOf(Clock.System.now()) }
    LaunchedEffect(Unit) {
        while (true) {
            now = Clock.System.now()
            delay(30_000)
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Perlu tindakan (${actions.size})", modifier = Modifier.tourTarget("queue"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        if (state.loadError != null) Text("Data belum diperbarui. Menampilkan hasil terakhir yang tersedia.")
        if (actions.isEmpty() && state.loadError == null) Text("Tidak ada yang menunggu")
        actions.forEach { action ->
            OutlinedButton(
                onClick = { state.openCashierAction(action) },
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Meja ${action.tableNumber} · ${action.kind.label}", fontWeight = FontWeight.SemiBold, color = KasirColors.PrimaryDarkNavy)
                    val minutes = action.waitingSince?.let { (now - it).inWholeMinutes.coerceAtLeast(0) }
                    val wait = when (minutes) { null -> "Waktu tidak tersedia"; 0L -> "Baru masuk"; else -> "$minutes menit" }
                    Text(if (action.inProgress) "$wait · Sedang ditangani" else wait, color = KasirColors.TextSecondary)
                }
            }
        }
    }
}

@Composable
fun CashierActionDialogs(state: CashierDashboardState) {
    state.reviewingSubmission?.let { (order, id) ->
        val submission = order.submissions.first { it.id == id }
        KitchenReviewDialog(order.tableNumber, submission, state.isBusy, state::closeSubmission, state::confirmReviewedSubmission)
    }
    state.openedRequestId?.let { id ->
        val request = state.requests.firstOrNull { it.id == id }
        AlertDialog(
            onDismissRequest = state::closeRequestDetail,
            title = { Text(request?.let { "Permintaan Meja ${it.tableNumber}" } ?: "Permintaan sudah ditutup") },
            text = {
                if (request != null) Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState())) {
                    TableRequestSection(
                        requests = listOf(request),
                        onRequestConfirm = { requestId, message -> state.confirmRequest(requestId, message) },
                        onRequestDismiss = state::dismissRequest
                    )
                }
            },
            confirmButton = { TextButton(state::closeRequestDetail, modifier = Modifier.heightIn(min = 48.dp)) { Text("Tutup") } }
        )
    }
}

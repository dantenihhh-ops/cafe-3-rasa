package com.cafe3rasa.kasir.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.cafe3rasa.kasir.state.CashierDashboardState
import com.cafe3rasa.kasir.theme.KasirColors
import kotlinx.coroutines.delay
import kotlinx.datetime.Clock

@Composable
fun KitchenSubmissions(state: CashierDashboardState) {
    val order = state.selectedOrder ?: return
    if (order.submissions.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("Kiriman untuk dapur · Meja ${order.tableNumber}", style = MaterialTheme.typography.titleMedium)
        order.submissions.forEach { submission ->
            val label = if (submission.isAddOn) "Tambahan" else "Pesanan pertama"
            val summary = "$label · ${submission.items.sumOf { it.quantity }} porsi"
            if (submission.confirmedAt == null) {
                OutlinedButton(
                    onClick = { state.openSubmission(order.id, submission.id) },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                ) { Text("Tinjau $summary") }
            } else {
                Text("$summary · Dikonfirmasi", color = KasirColors.TextSecondary)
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
        Text("Perlu tindakan (${actions.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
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
        AlertDialog(
            onDismissRequest = state::closeSubmission,
            title = { Text("Meja ${order.tableNumber} · ${if (submission.isAddOn) "Tambahan" else "Pesanan pertama"}") },
            text = {
                Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (submission.items.isEmpty()) Text("Tidak ada item tersisa dalam kiriman ini.")
                    submission.items.forEach { item ->
                        Column {
                            Text("${item.quantity} × ${item.name}", fontWeight = FontWeight.SemiBold)
                            item.note?.takeIf { it.isNotBlank() }?.let { Text(it) }
                        }
                    }
                    submission.customerNotes?.takeIf { it.isNotBlank() }?.let { Text("Catatan kiriman: $it") }
                }
            },
            confirmButton = { Button(state::confirmReviewedSubmission, enabled = !state.isBusy, modifier = Modifier.heightIn(min = 48.dp)) { Text("Konfirmasi kiriman") } },
            dismissButton = { TextButton(state::closeSubmission, modifier = Modifier.heightIn(min = 48.dp)) { Text("Kembali") } }
        )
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

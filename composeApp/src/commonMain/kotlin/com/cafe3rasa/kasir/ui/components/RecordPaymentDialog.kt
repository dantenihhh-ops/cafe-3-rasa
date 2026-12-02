package com.cafe3rasa.kasir.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.cafe3rasa.kasir.model.PaymentMethod
import com.cafe3rasa.kasir.state.CashierDashboardState
import com.cafe3rasa.kasir.state.formatRupiah

@Composable
fun RecordPaymentDialog(state: CashierDashboardState) {
    val order = state.paymentDraft ?: return
    AlertDialog(
        onDismissRequest = state::closePayment,
        title = { Text("Pembayaran Meja ${order.tableNumber}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("#${order.orderNumber}")
                Text(formatRupiah(order.total), style = MaterialTheme.typography.headlineSmall)
                if (!state.paymentNeedsCheck) {
                    Text("Pilih metode setelah uang diterima.")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(PaymentMethod.CASH to "Tunai", PaymentMethod.TRANSFER to "Transfer").forEach { (method, label) ->
                            FilterChip(
                                selected = state.paymentChoice == method,
                                onClick = { state.choosePayment(method) },
                                label = { Text(label) },
                                enabled = !state.isBusy,
                                modifier = Modifier.heightIn(min = 48.dp)
                            )
                        }
                    }
                }
                state.paymentNotice?.let { Text(it) }
            }
        },
        confirmButton = {
            Button(
                onClick = { state.resolvePayment(state.paymentNeedsCheck) },
                enabled = !state.isBusy && (state.paymentNeedsCheck || state.paymentChoice != null),
                modifier = Modifier.heightIn(min = 48.dp)
            ) {
                Text(when {
                    state.isBusy -> "Memeriksa…"
                    state.paymentNeedsCheck -> "Periksa pembayaran"
                    else -> "Catat pembayaran"
                })
            }
        },
        dismissButton = {
            if (!state.paymentNeedsCheck) TextButton(onClick = state::closePayment, enabled = !state.isBusy, modifier = Modifier.heightIn(min = 48.dp)) { Text("Batal") }
        }
    )
}

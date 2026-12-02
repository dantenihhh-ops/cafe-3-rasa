package com.cafe3rasa.kasir.state

import com.cafe3rasa.kasir.data.ServiceRequestDto
import com.cafe3rasa.kasir.data.TableDto
import kotlinx.datetime.Instant

enum class CashierActionKind(val label: String) {
    FIRST_ORDER("Pesanan pertama"), ADD_ON("Tambahan pesanan"), HELP("Permintaan bantuan"), BILL("Minta tagihan")
}

data class CashierAction(
    val id: String,
    val tableNumber: String,
    val kind: CashierActionKind,
    val waitingSince: Instant?,
    val orderId: String? = null,
    val submissionId: String? = null,
    val inProgress: Boolean = false
)

internal fun buildCashierActions(tables: List<TableDto>, requests: List<ServiceRequestDto>): List<CashierAction> {
    fun time(value: String?) = value?.let { runCatching { Instant.parse(it) }.getOrNull() }
    return buildList {
        for (table in tables) {
            val order = table.currentOrder ?: continue
            if (order.status != "MENUNGGU_KONFIRMASI") continue
            if (order.submissions.isEmpty()) {
                add(CashierAction(order.id, table.number, CashierActionKind.FIRST_ORDER, time(order.createdAt), order.id))
            } else for (submission in order.submissions.filter { it.confirmedAt == null }) {
                add(CashierAction(submission.id, table.number, if (submission.isAddOn) CashierActionKind.ADD_ON else CashierActionKind.FIRST_ORDER,
                    time(submission.createdAt), order.id, submission.id))
            }
        }
        for (request in requests.filter { it.status == "MENUNGGU" || it.status == "DIKONFIRMASI" }) {
            val kind = if (request.type == "MINTA_BILL") CashierActionKind.BILL else CashierActionKind.HELP
            add(CashierAction(request.id, request.tableNumber, kind, time(request.createdAt), inProgress = request.status == "DIKONFIRMASI"))
        }
    }.sortedWith(compareBy<CashierAction> { it.waitingSince == null }.thenBy { it.waitingSince }.thenBy { it.id })
}

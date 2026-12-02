package com.cafe3rasa.kasir.state

import com.cafe3rasa.kasir.data.OrderDto
import com.cafe3rasa.kasir.data.OrderSubmissionDto
import com.cafe3rasa.kasir.data.ServiceRequestDto
import com.cafe3rasa.kasir.data.TableDto
import kotlin.test.Test
import kotlin.test.assertEquals

class CashierActionTest {
    @Test
    fun oldestUnfinishedActionsAreShownEvenWithoutAnOrder() {
        val first = "2026-12-02T10:00:00Z"
        val second = "2026-12-02T10:03:00Z"
        val order = OrderDto("order", "TR-1", submissions = listOf(
            OrderSubmissionDto("confirmed", first, confirmedAt = second, isAddOn = false),
            OrderSubmissionDto("addition", second, isAddOn = true)
        ))
        val actions = buildCashierActions(
            listOf(TableDto(1, "01"), TableDto(2, "02", currentOrder = order)),
            listOf(
                ServiceRequestDto("help", "01", createdAt = first),
                ServiceRequestDto("finished", "01", status = "SELESAI", createdAt = first),
                ServiceRequestDto("bill", "02", type = "MINTA_BILL", status = "DIKONFIRMASI", createdAt = second)
            )
        )
        assertEquals(listOf("help", "addition", "bill"), actions.map { it.id })
        assertEquals(listOf(CashierActionKind.HELP, CashierActionKind.ADD_ON, CashierActionKind.BILL), actions.map { it.kind })
        assertEquals("order", actions[1].orderId)
        assertEquals(true, actions[2].inProgress)
    }
}

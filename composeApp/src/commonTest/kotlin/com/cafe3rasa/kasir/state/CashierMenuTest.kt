package com.cafe3rasa.kasir.state

import com.cafe3rasa.kasir.model.MenuCategory
import com.cafe3rasa.kasir.model.MenuItemModel
import kotlin.test.Test
import kotlin.test.assertEquals

class CashierMenuTest {
    @Test
    fun inactiveProductsStayInCatalogButAreNotOfferedForSale() {
        val state = CashierDashboardState()
        val available = MenuItemModel("abon", "Abon Toast", MenuCategory.CAMILAN, 36000)
        val archived = available.copy(id = "legacy", name = "testing", isAvailable = false)
        state.menuCatalog.addAll(listOf(archived, available))

        assertEquals(listOf(archived, available), state.menuCatalog.toList())
        assertEquals(listOf(available), state.filteredMenu)
    }
}

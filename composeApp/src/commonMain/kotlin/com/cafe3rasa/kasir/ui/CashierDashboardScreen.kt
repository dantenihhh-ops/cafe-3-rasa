package com.cafe3rasa.kasir.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.cafe3rasa.kasir.model.*
import com.cafe3rasa.kasir.state.CashierDashboardState
import com.cafe3rasa.kasir.state.MobileNavigationTab
import com.cafe3rasa.kasir.theme.KasirColors
import com.cafe3rasa.kasir.theme.KasirTypography
import com.cafe3rasa.kasir.state.AdminPanelState
import com.cafe3rasa.kasir.ui.components.*
import kotlinx.coroutines.launch
import kotlinx.datetime.toLocalDateTime
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CashierDashboardScreen(
    state: CashierDashboardState = remember { CashierDashboardState() },
    onOpenAdmin: () -> Unit = {},
    onLogout: () -> Unit = {}
) {
    val coroutineScope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    var showKasirMenu by remember { mutableStateOf(false) }
    val menuState = remember { AdminPanelState() }

    // Muat data dari server + sambungkan real-time saat dashboard tampil
    DisposableEffect(state) {
        state.start()
        onDispose { state.stop() }
    }

    // Tampilkan pesan dari state (hasil aksi, pesanan baru, error) sebagai snackbar
    LaunchedEffect(state.message) {
        state.message?.let { snackbarHostState.showSnackbar(it.text) }
    }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(KasirColors.Background)
    ) {
        val screenWidth = maxWidth
        // The split layout needs room for the fixed-width table list and order controls.
        val isCompact = screenWidth < 680.dp || maxHeight > screenWidth
        val isExpanded = !isCompact && screenWidth > 1024.dp
        val isMedium = !isCompact && !isExpanded

        Scaffold(
            snackbarHost = { AppSnackbarHost(snackbarHostState) },
            topBar = {
                CashierHeader(
                    isCompact = isCompact,
                    activeTableCount = state.tables.count { it.status != com.cafe3rasa.kasir.model.TableStatus.KOSONG },
                    currentTimeText = rememberWitaClock(),
                    onNotificationClick = {
                        coroutineScope.launch {
                            snackbarHostState.showSnackbar(
                                if (state.requests.isEmpty()) "Tidak ada permintaan meja."
                                else "Notifikasi: ${state.requests.size} permintaan meja menunggu."
                            )
                        }
                    },
                    onAdminClick = {
                        onOpenAdmin()
                    },
                    onLogout = { onLogout() },
                    onOpenMenu = { showKasirMenu = true },
                    onDashboard = { showKasirMenu = false }
                )
            },
            bottomBar = {
                Column {
                    if (state.paymentDraft == null) state.paymentNotice?.let {
                        Text(it, modifier = Modifier.fillMaxWidth().background(KasirColors.Surface).padding(12.dp))
                    }
                    state.selectedOrder?.let { order ->
                        PaymentSummaryBar(
                            tableNumber = state.selectedTableNumber,
                            itemCount = state.totalItemCount,
                            totalRupiah = state.totalRupiah,
                            status = when {
                                order.paymentBillStatus == "LUNAS" -> "Lunas · ${state.selectedPaymentMethod.label}"
                                order.status == "MENUNGGU_KONFIRMASI" -> "Menunggu konfirmasi dapur"
                                else -> "Belum bayar"
                            },
                            enabled = !state.isBusy && order.paymentBillStatus != "LUNAS" && order.status in listOf("DIPROSES", "DISAJIKAN"),
                            onReview = state::openPayment
                        )
                    }
                }
            }
        ) { paddingValues ->
            RecordPaymentDialog(state)
            CashierActionDialogs(state)
            // Tarik layar ke bawah untuk memuat ulang data dari server
            PullToRefreshBox(
                isRefreshing = state.isRefreshing,
                onRefresh = { state.refresh() },
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
            ) {
              Column(modifier = Modifier.fillMaxSize()) {
                ConnectionBanner(state = state)
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                when {
                    isExpanded -> {
                        // Desktop / POS Terminal: Full 2-column layout matching reference mockup
                        ExpandedDashboardLayout(state = state)
                    }
                    isMedium -> {
                        // Tablet / Medium Screen: Adaptive 2-column layout
                        MediumDashboardLayout(state = state)
                    }
                    else -> {
                        // Mobile Phone: Segmented Tab View with Bottom Sticky Summary
                        CompactDashboardLayout(state = state)
                    }
                }
                }
              }
            }

            // Overlay Kelola Menu Kasir
            if (showKasirMenu) {
                Box(modifier = Modifier.fillMaxSize().background(KasirColors.Background)) {
                    KasirMenuScreen(
                        state = menuState,
                        onBack = { showKasirMenu = false },
                        onLogout = onLogout
                    )
                }
            }

            // Dialog konfirmasi Batalkan Pesanan
            if (state.showCancelOrderDialog) {
                CancelOrderDialog(
                    tableNumber = state.selectedTableNumber,
                    summary = state.cancelOrderSummary,
                    onConfirm = { state.cancelSelectedOrder() },
                    onDismiss = { state.showCancelOrderDialog = false }
                )
            }

            // Dialog Ganti Meja (Pindah ke meja yang berstatus kosong/belum aktif)
            if (state.showChangeTableDialog) {
                ChangeTableDialog(
                    currentTableNumber = state.selectedTableNumber,
                    emptyTables = state.emptyTables,
                    onTableSelected = { targetNumber ->
                        state.switchTableTo(targetNumber)
                    },
                    onDismiss = { state.showChangeTableDialog = false }
                )
            }
        }

        // Bunyi + getar setiap ada notifikasi baru
        val playAlertSound = com.cafe3rasa.kasir.data.rememberAlertSound()
        LaunchedEffect(state.topAlert?.id) {
            if (state.topAlert != null) playAlertSound()
        }

        // Notifikasi pesanan baru / panggilan bantuan: turun dari atas ± 5 detik lalu naik lagi
        TopAlertBanner(
            alert = state.topAlert,
            modifier = Modifier.align(Alignment.TopCenter).statusBarsPadding(),
            onClick = { alert ->
                // Ketuk notifikasi pesanan → buka meja yang memesan
                val table = Regex("Meja (\\w+)").find(alert.subtitle + " " + alert.title)?.groupValues?.get(1)
                if (table != null) state.openTableFromAlert(table)
            }
        )
    }
}

/** Jam real-time WITA untuk header kasir, mis. "14:05 WITA" */
@Composable
private fun rememberWitaClock(): String {
    fun now(): String {
        val t = kotlinx.datetime.Clock.System.now().toLocalDateTime(kotlinx.datetime.TimeZone.of("Asia/Makassar"))
        return "${t.hour.toString().padStart(2, '0')}:${t.minute.toString().padStart(2, '0')} WITA"
    }
    var text by remember { mutableStateOf(now()) }
    LaunchedEffect(Unit) {
        while (true) {
            kotlinx.coroutines.delay(15_000)
            text = now()
        }
    }
    return text
}

/**
 * Banner status koneksi: tampil saat data belum termuat, gagal dimuat,
 * atau koneksi real-time terputus.
 */
@Composable
private fun ConnectionBanner(state: CashierDashboardState) {
    val (text, isError) = when {
        !state.isLoadedOnce && state.loadError == null -> "Memuat data dari server..." to false
        state.loadError != null -> "Gagal memuat: ${state.loadError}. Tarik ke bawah untuk mencoba lagi." to true
        !state.isRealtimeConnected -> "Notifikasi real-time terputus. Data dimuat ulang otomatis tiap 15 detik." to true
        else -> return
    }
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(if (isError) KasirColors.PeachSoft else KasirColors.MintSoft)
            .padding(horizontal = 14.dp, vertical = 8.dp)
    ) {
        Text(
            text = text,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium,
            color = if (isError) KasirColors.AccentRust else KasirColors.PrimaryTeal
        )
    }
}

/**
 * Layout untuk Desktop / Terminal POS (> 1024dp)
 * Persis seperti pada mockup referensi Kasir-Dashboard.dc.html
 */
@Composable
private fun ExpandedDashboardLayout(
    state: CashierDashboardState
) {
    val leftScrollState = rememberScrollState()
    val rightScrollState = rememberScrollState()

    Row(
        modifier = Modifier
            .fillMaxSize()
            .background(KasirColors.Background)
    ) {
        // Left Panel (Aside: 384dp)
        Column(
            modifier = Modifier
                .width(384.dp)
                .fillMaxHeight()
                .background(KasirColors.Surface)
                .border(width = 1.dp, color = KasirColors.Border)
                .verticalScroll(leftScrollState)
                .padding(18.dp, 16.dp, 16.dp, 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Table Map
            CashierActionQueue(state)
            TableMapSection(
                tables = state.filteredTables,
                selectedTableNumber = state.selectedTableNumber,
                activeFilter = state.activeTableFilter,
                onFilterSelected = { state.activeTableFilter = it },
                onTableSelected = { state.selectTable(it) }
            )

            // Divider
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(KasirColors.Border)
            )

            // Table Requests
            TableRequestSection(
                requests = state.requests,
                onRequestConfirm = { id, msg -> state.confirmRequest(id, msg) },
                onRequestDismiss = { state.dismissRequest(it) }
            )
        }

        // Right Panel (Main Content Workspace)
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .verticalScroll(rightScrollState)
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            val currentTable = state.tables.firstOrNull { it.number == state.selectedTableNumber }

            // Selected Table & Order List
            KitchenSubmissions(state)
            OrderDetailSection(
                tableNumber = state.selectedTableNumber,
                isOccupied = state.selectedTableOccupied,
                tableStatus = currentTable?.status ?: TableStatus.TERISI_BELUM_BAYAR,
                orderSource = currentTable?.orderSource ?: OrderSource.KASIR,
                paymentMethod = currentTable?.paymentMethod ?: PaymentMethod.BELUM_DIPILIH,
                orderItems = state.orderItems,
                onConfirmNewOrder = { state.selectedOrder?.let { state.confirmNewOrder(it) } },
                hasSubmissionHistory = state.selectedOrder?.submissions?.isNotEmpty() == true,
                orderStatus = state.selectedOrder?.status,
                isPaid = state.selectedOrder?.paymentBillStatus == "LUNAS",
                onMarkServed = { state.markOrderServed() },
                onToggleOccupancy = { state.toggleOccupancy() },
                onClearTable = { state.clearTable() },
                onChangeTable = { state.showChangeTableDialog = true },
                hasUnpaidOrder = state.hasUnpaidOrder,
                onCancelOrder = { state.showCancelOrderDialog = true },
                onIncrementQty = { state.incrementQuantity(it) },
                onDecrementQty = { state.decrementQuantity(it) }
            )

            // Quick Menu Section dengan Filter Kategori & Label Opsional
            QuickMenuSection(
                menuItems = state.filteredMenu,
                activeCategory = state.activeMenuCategory,
                activeTagFilter = state.activeTagFilter,
                availableTags = state.availableTags,
                searchQuery = state.menuSearchQuery,
                onCategorySelected = { state.activeMenuCategory = it },
                onTagFilterSelected = { state.activeTagFilter = it },
                onSearchQueryChange = { state.menuSearchQuery = it },
                onAddItem = { state.addMenuItemToOrder(it) }
            )

        }
    }
}

/**
 * Layout untuk Tablet (680dp - 1024dp)
 */
@Composable
private fun MediumDashboardLayout(
    state: CashierDashboardState
) {
    val leftScrollState = rememberScrollState()
    val rightScrollState = rememberScrollState()

    Row(
        modifier = Modifier
            .fillMaxSize()
            .background(KasirColors.Background)
    ) {
        // Left Column (320dp)
        Column(
            modifier = Modifier
                .width(320.dp)
                .fillMaxHeight()
                .background(KasirColors.Surface)
                .border(width = 1.dp, color = KasirColors.Border)
                .verticalScroll(leftScrollState)
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            CashierActionQueue(state)
            TableMapSection(
                tables = state.filteredTables,
                selectedTableNumber = state.selectedTableNumber,
                activeFilter = state.activeTableFilter,
                onFilterSelected = { state.activeTableFilter = it },
                onTableSelected = { state.selectTable(it) }
            )

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(KasirColors.Border)
            )

            TableRequestSection(
                requests = state.requests,
                onRequestConfirm = { id, msg -> state.confirmRequest(id, msg) },
                onRequestDismiss = { state.dismissRequest(it) }
            )
        }

        // Right Column
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .verticalScroll(rightScrollState)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            val currentTable = state.tables.firstOrNull { it.number == state.selectedTableNumber }

            KitchenSubmissions(state)
            OrderDetailSection(
                tableNumber = state.selectedTableNumber,
                isOccupied = state.selectedTableOccupied,
                tableStatus = currentTable?.status ?: TableStatus.TERISI_BELUM_BAYAR,
                orderSource = currentTable?.orderSource ?: OrderSource.KASIR,
                paymentMethod = currentTable?.paymentMethod ?: PaymentMethod.BELUM_DIPILIH,
                orderItems = state.orderItems,
                onConfirmNewOrder = { state.selectedOrder?.let { state.confirmNewOrder(it) } },
                hasSubmissionHistory = state.selectedOrder?.submissions?.isNotEmpty() == true,
                orderStatus = state.selectedOrder?.status,
                isPaid = state.selectedOrder?.paymentBillStatus == "LUNAS",
                onMarkServed = { state.markOrderServed() },
                onToggleOccupancy = { state.toggleOccupancy() },
                onClearTable = { state.clearTable() },
                onChangeTable = { state.showChangeTableDialog = true },
                hasUnpaidOrder = state.hasUnpaidOrder,
                onCancelOrder = { state.showCancelOrderDialog = true },
                onIncrementQty = { state.incrementQuantity(it) },
                onDecrementQty = { state.decrementQuantity(it) }
            )

            QuickMenuSection(
                menuItems = state.filteredMenu,
                activeCategory = state.activeMenuCategory,
                activeTagFilter = state.activeTagFilter,
                availableTags = state.availableTags,
                searchQuery = state.menuSearchQuery,
                onCategorySelected = { state.activeMenuCategory = it },
                onTagFilterSelected = { state.activeTagFilter = it },
                onSearchQueryChange = { state.menuSearchQuery = it },
                onAddItem = { state.addMenuItemToOrder(it) }
            )

        }
    }
}

/**
 * Layout untuk HP / Smartphone (< 680dp)
 * Navigasi tab responsif agar mudah digunakan dengan 1 tangan oleh kasir.
 */
@Composable
private fun CompactDashboardLayout(
    state: CashierDashboardState
) {
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(KasirColors.Background)
    ) {
        // Tab Switcher
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(KasirColors.Surface)
                .border(1.dp, KasirColors.Border)
                .padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            MobileNavigationTab.values().forEach { tab ->
                val isSelected = tab == state.mobileTab
                val badgeCount = when (tab) {
                    MobileNavigationTab.TABLE_MAP -> state.cashierActions.size
                    MobileNavigationTab.ORDER_DETAIL -> state.totalItemCount
                    MobileNavigationTab.QUICK_MENU -> null
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .then(when (tab) {
                            MobileNavigationTab.ORDER_DETAIL -> Modifier.tourTarget("cashier-detail-tab")
                            MobileNavigationTab.QUICK_MENU -> Modifier.tourTarget("cashier-menu-tab")
                            else -> Modifier
                        })
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (isSelected) KasirColors.PrimaryTeal else KasirColors.Surface)
                        .border(
                            1.dp,
                            if (isSelected) KasirColors.PrimaryTeal else KasirColors.BorderLight,
                            RoundedCornerShape(8.dp)
                        )
                        .clickable { state.mobileTab = tab },
                    contentAlignment = Alignment.Center
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = tab.label,
                            style = KasirTypography.labelLarge.copy(
                                fontSize = 11.5.sp,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                                color = if (isSelected) KasirColors.TextWhite else KasirColors.TextSecondary
                            )
                        )

                        if (badgeCount != null && badgeCount > 0) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(if (isSelected) KasirColors.AccentRust else KasirColors.PrimaryDarkNavy)
                                    .padding(horizontal = 5.dp, vertical = 1.dp)
                            ) {
                                Text(
                                    text = badgeCount.toString(),
                                    style = KasirTypography.labelSmall.copy(
                                        fontSize = 9.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = KasirColors.TextWhite
                                    )
                                )
                            }
                        }
                    }
                }
            }
        }

        // Tab Content
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .verticalScroll(scrollState)
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            when (state.mobileTab) {
                MobileNavigationTab.TABLE_MAP -> {
                    CashierActionQueue(state)
                    TableMapSection(
                        tables = state.filteredTables,
                        selectedTableNumber = state.selectedTableNumber,
                        activeFilter = state.activeTableFilter,
                        onFilterSelected = { state.activeTableFilter = it },
                        onTableSelected = {
                            state.selectTable(it)
                            state.mobileTab = MobileNavigationTab.ORDER_DETAIL
                        }
                    )

                    Spacer(modifier = Modifier.height(10.dp))

                    TableRequestSection(
                        requests = state.requests,
                        onRequestConfirm = { id, msg -> state.confirmRequest(id, msg) },
                onRequestDismiss = { state.dismissRequest(it) }
                    )
                }

                MobileNavigationTab.ORDER_DETAIL -> {
                    val currentTable = state.tables.firstOrNull { it.number == state.selectedTableNumber }

                    KitchenSubmissions(state)
                    OrderDetailSection(
                        tableNumber = state.selectedTableNumber,
                        isOccupied = state.selectedTableOccupied,
                        tableStatus = currentTable?.status ?: TableStatus.TERISI_BELUM_BAYAR,
                        orderSource = currentTable?.orderSource ?: OrderSource.KASIR,
                        paymentMethod = currentTable?.paymentMethod ?: PaymentMethod.BELUM_DIPILIH,
                        orderItems = state.orderItems,
                        onConfirmNewOrder = { state.selectedOrder?.let { state.confirmNewOrder(it) } },
                        hasSubmissionHistory = state.selectedOrder?.submissions?.isNotEmpty() == true,
                orderStatus = state.selectedOrder?.status,
                isPaid = state.selectedOrder?.paymentBillStatus == "LUNAS",
                onMarkServed = { state.markOrderServed() },
                        onToggleOccupancy = { state.toggleOccupancy() },
                        onClearTable = { state.clearTable() },
                        onChangeTable = { state.showChangeTableDialog = true },
                        hasUnpaidOrder = state.hasUnpaidOrder,
                        onCancelOrder = { state.showCancelOrderDialog = true },
                        onIncrementQty = { state.incrementQuantity(it) },
                        onDecrementQty = { state.decrementQuantity(it) }
                    )

                }

                MobileNavigationTab.QUICK_MENU -> {
                    QuickMenuSection(
                        menuItems = state.filteredMenu,
                        activeCategory = state.activeMenuCategory,
                        activeTagFilter = state.activeTagFilter,
                        availableTags = state.availableTags,
                        searchQuery = state.menuSearchQuery,
                        onCategorySelected = { state.activeMenuCategory = it },
                        onTagFilterSelected = { state.activeTagFilter = it },
                        onSearchQueryChange = { state.menuSearchQuery = it },
                        onAddItem = {
                            state.addMenuItemToOrder(it)
                        }
                    )
                }
            }
        }
    }
}


// ─── Preview Langsung (buka file ini → lihat preview di panel kanan) ─────────

@org.jetbrains.compose.ui.tooling.preview.Preview
@androidx.compose.runtime.Composable
private fun PreviewDashboardTablet() {
    com.cafe3rasa.kasir.theme.KasirCafeTheme {
        CashierDashboardScreen()
    }
}

@org.jetbrains.compose.ui.tooling.preview.Preview
@androidx.compose.runtime.Composable
private fun PreviewDashboardHP() {
    com.cafe3rasa.kasir.theme.KasirCafeTheme {
        CashierDashboardScreen()
    }
}

/** Konfirmasi sebelum membatalkan pesanan (tidak bisa dikembalikan) */
@Composable
private fun CancelOrderDialog(tableNumber: String, summary: String, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = KasirColors.Surface,
        title = {
            Text("Batalkan pesanan Meja $tableNumber?", fontWeight = FontWeight.Bold, fontSize = 17.sp, color = KasirColors.TextPrimary)
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (summary.isNotBlank()) {
                    Text(summary, fontWeight = FontWeight.Bold, fontSize = 13.5.sp, color = KasirColors.AccentRust)
                }
                Text(
                    "Pesanan akan ditandai DIBATALKAN, tidak dihitung di laporan pendapatan, dan meja dikosongkan. " +
                        "Pelanggan di meja ini juga mendapat pemberitahuan. Tindakan ini tidak bisa dibatalkan.",
                    fontSize = 13.sp, lineHeight = 18.sp, color = KasirColors.TextSecondary
                )
            }
        },
        confirmButton = {
            androidx.compose.material3.Button(
                onClick = onConfirm,
                shape = RoundedCornerShape(9.dp),
                colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = KasirColors.AccentRust)
            ) { Text("Ya, Batalkan", fontWeight = FontWeight.Bold, color = androidx.compose.ui.graphics.Color.White) }
        },
        dismissButton = {
            androidx.compose.material3.TextButton(onClick = onDismiss) {
                Text("Tidak", fontWeight = FontWeight.Bold, color = KasirColors.TextSecondary)
            }
        }
    )
}

package com.cafe3rasa.kasir.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Info
import androidx.compose.material3.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.Alignment
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import com.cafe3rasa.kasir.auth.UserRole
import com.cafe3rasa.kasir.data.storageGet
import com.cafe3rasa.kasir.data.storagePut

internal val LocalStaffInfo = staticCompositionLocalOf<() -> Unit> { {} }
private val anchors = compositionLocalOf<MutableMap<String, Rect>?> { null }
internal fun Modifier.tourTarget(id:String): Modifier = composed {
    val targets = anchors.current
    DisposableEffect(id, targets) { onDispose { targets?.remove(id) } }
    onGloballyPositioned { c -> targets?.set(id,c.boundsInRoot()) }
}
private data class GuideStep(val id: String, val title: String, val text: String, val targets: List<String>)

private val cashierSteps = listOf(
    GuideStep("queue", "Pilih meja dan tangani antrean", "Peta Meja membuka detail meja. Di Perlu tindakan, tinjau kiriman sebelum konfirmasi atau buka permintaan meja untuk membalas panggilan pelanggan.", listOf("queue", "map", "review", "requests")),
    GuideStep("order", "Pantau kiriman dan tutup tagihan", "Pilih Tandai Disajikan setelah makanan sampai. Cocokkan tagihan, catat pembayaran setelah uang diterima, dan kosongkan meja saat tamu selesai.", listOf("table-detail", "served", "bill", "pay", "clear", "cashier-detail-tab")),
    GuideStep("menu", "Tambahkan menu untuk meja", "Cari menu atau pakai kategori dan label. Cek nomor meja sebelum menambahkan item.", listOf("menu-search", "menu-category", "menu-tags", "cashier-menu-tab"))
)

private val adminSteps = listOf(
    GuideStep("products", "Kelola katalog", "Di Produk, atur harga, foto, dan kategori. Tandai Habis bila stok kosong agar pelanggan tidak bisa memesannya.", listOf("PRODUK", "products", "categories")),
    GuideStep("tables", "Kelola meja dan QR", "Di Meja, pilih meja dan periksa tujuan QR. Unduh atau cetak label setelah nomornya cocok dengan meja fisik.", listOf("MEJA", "table-list", "qr-preview")),
    GuideStep("reports", "Periksa penjualan dan ulasan", "Di Laporan, pilih periode transaksi lunas atau unduh CSV. Ulasan pelanggan dibuka terpisah tanpa mengganti periode.", listOf("LAPORAN", "period", "reviews")),
    GuideStep("accounts", "Kelola akses staf", "Di Akun, buat akun kasir terpisah dan periksa peran serta statusnya sebelum memberi akses.", listOf("AKUN", "accounts"))
)

@Composable
internal fun StaffInfoButton(compact: Boolean) {
    val open = LocalStaffInfo.current
    if (compact) IconButton(onClick = open) { Icon(Icons.Default.Info, "Info Aplikasi") }
    else TextButton(onClick = open) { Text("Info Aplikasi") }
}

@Composable
internal fun StaffGuideHost(role: UserRole?, version: String, content: @Composable () -> Unit) {
    val key = "tour.v4.${role?.name}"
    val steps = if (role == UserRole.ADMIN) adminSteps else cashierSteps
    val targets = remember(key) { mutableStateMapOf<String,Rect>() }
    var seen by remember(key) { mutableStateOf(storageGet(key).orEmpty().split(',').toSet()) }
    var history by remember(key) { mutableStateOf(emptyList<String>()) }
    var info by rememberSaveable(key) { mutableStateOf(false) }
    fun save(ids:Set<String>) { seen=ids; storagePut(key,ids.joinToString(",")) }
    Box(Modifier.fillMaxSize()) {
        CompositionLocalProvider(LocalStaffInfo provides { info = true }, anchors provides targets) { content() }
        val visible = steps.filter { step -> step.targets.any { targets[it]?.isEmpty == false } }
        val step = visible.firstOrNull { it.id !in seen }
        if(role!=null && !info && step!=null) {
            val holes = step.targets.mapNotNull { targets[it]?.takeUnless(Rect::isEmpty) }
            val r = holes.first()
            Canvas(Modifier.matchParentSize().pointerInput(Unit){ detectTapGestures {} }) {
                fun cut(index: Int) {
                    val hole = holes.getOrNull(index)
                    if (hole == null) drawRect(Color.Black.copy(alpha = .72f))
                    else clipRect(hole.left - 4, hole.top - 4, hole.right + 4, hole.bottom + 4, clipOp = ClipOp.Difference) { cut(index + 1) }
                }
                cut(0)
            }
            BoxWithConstraints(Modifier.matchParentSize()) {
                val density=LocalDensity.current
                val bottom=with(density){r.bottom.toDp()}; val top=with(density){r.top.toDp()}
                val below=bottom+220.dp < maxHeight
                val width=minOf(maxWidth-16.dp,368.dp)
                val x=(with(density){r.center.x.toDp()}-width/2).coerceIn(8.dp,maxOf(8.dp,maxWidth-width-8.dp))
                Surface(Modifier.align(if(below) Alignment.TopStart else Alignment.BottomStart).offset(x=x,y=if(below) bottom+8.dp else -(maxHeight-top+8.dp).coerceAtMost(maxHeight/2)).width(width),shape=MaterialTheme.shapes.large) {
                    Column(Modifier.padding(14.dp)) {
                        Text(step.title,style=MaterialTheme.typography.titleLarge); Text(step.text)
                        Row {
                            TextButton(onClick={save(steps.map { it.id }.toSet());history=emptyList()}){Text("Lewati")}
                            Spacer(Modifier.weight(1f))
                            val prev=history.lastOrNull { id -> visible.any { it.id == id } }
                            if(prev!=null) TextButton(onClick={save(seen-prev);history=history.takeWhile{it!=prev}}){Text("Kembali")}
                            Button(onClick={history=history+step.id;save(seen+step.id)}){Text(if(visible.count{it.id !in seen}==1) "Selesai" else "Lanjut")}
                        }
                    }
                }
            }
        }
    }
    if (role!=null && info) StaffAboutDialog(if (role == UserRole.ADMIN) "admin" else "kasir", version, dismiss={info=false},replay={info=false;history=emptyList();save(emptySet())})
}

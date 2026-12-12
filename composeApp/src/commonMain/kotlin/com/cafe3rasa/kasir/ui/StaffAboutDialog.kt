package com.cafe3rasa.kasir.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import org.jetbrains.compose.resources.painterResource
import pbl.composeapp.generated.resources.Res
import pbl.composeapp.generated.resources.logo_tiga_rasa

private val ink = Color(0xff163632)
private val mint = Color(0xffe2f2ec)

@Composable
internal fun StaffAboutDialog(role: String, version: String, dismiss: () -> Unit, replay: () -> Unit) {
    Dialog(onDismissRequest = dismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            Modifier.padding(12.dp).widthIn(max = 760.dp).fillMaxWidth().heightIn(max = 620.dp),
            shape = RoundedCornerShape(20.dp), color = Color.White, contentColor = ink
        ) {
            Column {
                Row(
                    Modifier.fillMaxWidth().background(ink).padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Surface(shape = RoundedCornerShape(12.dp), color = Color.White) {
                        Image(painterResource(Res.drawable.logo_tiga_rasa), null, Modifier.size(48.dp).padding(4.dp))
                    }
                    Column {
                        Text("Info Aplikasi", style = MaterialTheme.typography.titleLarge, color = Color.White)
                        Text("Cafe 3 Rasa by Maharewa", color = mint)
                    }
                }
                Column(
                    Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    AboutSection("Layanan Bantuan & CS") {
                        Detail("WhatsApp Hotline CS", "+62 821-3456-7890 · Aktif 08.00–23.00 WITA")
                        Detail("Email Dukungan", "support@tigarasa-cafe.id · Respons tiket 1×24 jam")
                    }
                    AboutSection("Info & Deskripsi Aplikasi") {
                        Detail("Nama Sistem", "Tiga Rasa POS & E-Menu")
                        Detail("Versi Rilis", "v$version")
                        Text("Sistem kasir dan pemesanan digital untuk Cafe 3 Rasa. Pelanggan memesan lewat QR meja, kasir menangani pesanan dan pembayaran, lalu admin melihat transaksi di laporan.")
                    }
                    AboutSection("Pencipta & Pengembang") {
                        Detail("Tim pengembang · Kelompok 7", "Makmur, Jayadi, Aldriansyah")
                        Detail("Project-Based Learning (PBL)", "Digitalisasi UMKM restoran · Politeknik Negeri Ujung Pandang")
                        Detail("Mitra proyek", "Cafe 3 Rasa by Maharewa")
                    }
                }
                HorizontalDivider()
                Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = dismiss) { Text("Tutup") }
                    Spacer(Modifier.weight(1f))
                    Button(onClick = replay, colors = ButtonDefaults.buttonColors(containerColor = ink)) {
                        Text("Buka panduan $role")
                    }
                }
            }
        }
    }
}

@Composable
private fun AboutSection(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().background(mint, RoundedCornerShape(12.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        content()
    }
}

@Composable
private fun Detail(label: String, text: String) {
    Column {
        Text(label, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}

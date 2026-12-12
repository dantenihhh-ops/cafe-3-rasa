package com.cafe3rasa.kasir

import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.WindowPlacement
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import org.jetbrains.compose.resources.painterResource
import pbl.composeapp.generated.resources.Res
import pbl.composeapp.generated.resources.logo_tiga_rasa

fun main() = application {
    Window(
        onCloseRequest = ::exitApplication,
        title = "Dashboard Kasir — Cafe 3 Rasa",
        // Ikon jendela & taskbar memakai logo Tiga Rasa
        icon = painterResource(Res.drawable.logo_tiga_rasa),
        state = rememberWindowState(
            width = 1280.dp,
            height = 850.dp,
            placement = WindowPlacement.Maximized
        )
    ) {
        App()
    }
}

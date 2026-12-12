package com.cafe3rasa.kasir.data

import androidx.compose.runtime.Composable

/**
 * Bunyi notifikasi untuk pesanan baru / panggilan bantuan di app kasir.
 * Android: suara notifikasi bawaan HP + getar. Desktop: nada "ding-dong".
 */
@Composable
expect fun rememberAlertSound(): () -> Unit

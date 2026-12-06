package com.cafe3rasa.kasir.ui.admin

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable

@Composable
internal actual fun AdminDetailBackHandler(onBack: () -> Unit) = BackHandler(onBack = onBack)

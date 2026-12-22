package com.redpen.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val Light = lightColorScheme(
    primary = Color(0xFFB3261E),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFBE3E1),
    onPrimaryContainer = Color(0xFF410E0B),
    secondaryContainer = Color(0xFFE6E8EB),
    onSecondaryContainer = Color(0xFF1F2328),
    background = Color.White,
    onBackground = Color(0xFF1F2328),
    surface = Color.White,
    onSurface = Color(0xFF1F2328),
    surfaceVariant = Color(0xFFF1F3F4),
    onSurfaceVariant = Color(0xFF545A61),
    surfaceContainerLow = Color.White,
    surfaceContainer = Color(0xFFF1F3F4),
    surfaceContainerHigh = Color.White,
    surfaceContainerHighest = Color(0xFFE6E8EB),
    outline = Color(0xFF7A8087),
    outlineVariant = Color(0xFFD5D9DD),
)

private val Dark = darkColorScheme(
    primary = Color(0xFFFF8A80),
    onPrimary = Color(0xFF4A0D09),
    primaryContainer = Color(0xFF5C1F1B),
    onPrimaryContainer = Color(0xFFFFDAD6),
    secondaryContainer = Color(0xFF363B41),
    onSecondaryContainer = Color(0xFFE4E7EA),
    background = Color(0xFF15181B),
    onBackground = Color(0xFFE4E7EA),
    surface = Color(0xFF15181B),
    onSurface = Color(0xFFE4E7EA),
    surfaceVariant = Color(0xFF24282D),
    onSurfaceVariant = Color(0xFFB4BAC1),
    surfaceContainerLow = Color(0xFF1C2024),
    surfaceContainer = Color(0xFF24282D),
    surfaceContainerHigh = Color(0xFF24282D),
    surfaceContainerHighest = Color(0xFF363B41),
    outline = Color(0xFF8A9098),
    outlineVariant = Color(0xFF3D4349),
)

@Composable
fun RedPenTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) Dark else Light, content = content)
}

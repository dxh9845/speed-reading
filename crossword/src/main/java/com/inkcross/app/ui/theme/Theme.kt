package com.inkcross.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import com.inkcross.app.ink.GridColors

private val DarkColors = darkColorScheme(
    primary = Color(0xFF9FC6FF),
    onPrimary = Color(0xFF00325C),
    primaryContainer = Color(0xFF1D4B7C),
    onPrimaryContainer = Color(0xFFD5E4FF),
    secondary = Color(0xFFB7C6DA),
    tertiary = Color(0xFFF2B8A0),
    background = Color(0xFF11151A),
    surface = Color(0xFF11151A),
    surfaceVariant = Color(0xFF262C34),
)

private val LightColors = lightColorScheme(
    primary = Color(0xFF1F5A96),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFD5E4FF),
    onPrimaryContainer = Color(0xFF001B36),
    secondary = Color(0xFF52606F),
    tertiary = Color(0xFFA8492B),
    background = Color(0xFFFAF9F6),
    surface = Color(0xFFFAF9F6),
    surfaceVariant = Color(0xFFE6E9EE),
)

/**
 * The grid is drawn on a canvas rather than by Compose, so its colours are handed over
 * explicitly. They are deliberately not the theme's colours everywhere: a crossword needs
 * paper-like squares and solid black blocks to stay readable, in either mode.
 */
fun gridColors(dark: Boolean): GridColors = if (dark) {
    GridColors(
        background = Color(0xFF11151A).toArgb(),
        square = Color(0xFF1F252D).toArgb(),
        block = Color(0xFF05070A).toArgb(),
        gridLine = Color(0xFF48525E).toArgb(),
        cursor = Color(0xFF7A5B12).toArgb(),
        entryHighlight = Color(0xFF2C4260).toArgb(),
        hover = Color(0x33FFFFFF).toArgb(),
        letter = Color(0xFFF2F5F9).toArgb(),
        revealedLetter = Color(0xFF7FB0FF).toArgb(),
        wrong = Color(0xFFFF8A80).toArgb(),
        number = Color(0xFF9AA6B4).toArgb(),
        ink = Color(0xFF9FC6FF).toArgb(),
        circle = Color(0xFF6C7787).toArgb(),
        shade = Color(0xFF2A313A).toArgb(),
    )
} else {
    GridColors(
        background = Color(0xFFFAF9F6).toArgb(),
        square = Color.White.toArgb(),
        block = Color(0xFF14181D).toArgb(),
        gridLine = Color(0xFF6B7480).toArgb(),
        cursor = Color(0xFFFFE082).toArgb(),
        entryHighlight = Color(0xFFCFE2FF).toArgb(),
        hover = Color(0x1A000000).toArgb(),
        letter = Color(0xFF10151B).toArgb(),
        revealedLetter = Color(0xFF1F5A96).toArgb(),
        wrong = Color(0xFFC0392B).toArgb(),
        number = Color(0xFF5C6672).toArgb(),
        ink = Color(0xFF1F5A96).toArgb(),
        circle = Color(0xFF8A939F).toArgb(),
        shade = Color(0xFFE4E7EC).toArgb(),
    )
}

@Composable
fun InkCrossTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content,
    )
}

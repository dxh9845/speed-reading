package com.speedreading.briefing.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Reply
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Favorite
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocalShipping
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import com.speedreading.briefing.core.Topic

/** What to do about a card: sets the section's icon and the card's colour, from the wallpaper palette. */
enum class Section(val title: String, val icon: ImageVector) {
    PRIORITY("Priority people", Icons.Outlined.Star),
    REPLY("Needs a reply", Icons.AutoMirrored.Outlined.Reply),
    TODO("To do", Icons.Outlined.CheckCircle),
    RAW("Not summarised", Icons.AutoMirrored.Outlined.HelpOutline),
    FYI("FYI", Icons.Outlined.Info),
    IGNORED("Ignored", Icons.Outlined.VisibilityOff),
    DONE("Done", Icons.Outlined.CheckCircle),
}

/** Background, then text. */
val Section.colors: Pair<Color, Color>
    @Composable get() = with(MaterialTheme.colorScheme) {
        when (this@colors) {
            Section.PRIORITY, Section.REPLY -> primaryContainer to onPrimaryContainer
            Section.TODO -> tertiaryContainer to onTertiaryContainer
            Section.FYI -> secondaryContainer to onSecondaryContainer
            else -> surfaceContainerHigh to onSurface
        }
    }

val Topic.icon: ImageVector
    get() = when (this) {
        Topic.PEOPLE -> Icons.Outlined.Groups
        Topic.WORK -> Icons.Outlined.Work
        Topic.MONEY -> Icons.Outlined.Payments
        Topic.PLANS -> Icons.Outlined.Event
        Topic.SHOPPING -> Icons.Outlined.LocalShipping
        Topic.HEALTH -> Icons.Outlined.Favorite
        Topic.HOME -> Icons.Outlined.Home
        Topic.NEWS -> Icons.Outlined.Campaign
        Topic.OTHER -> Icons.AutoMirrored.Outlined.Chat
    }

private val Topic.hue: Float
    get() = when (this) {
        Topic.PEOPLE -> 330f
        Topic.WORK -> 215f
        Topic.MONEY -> 140f
        Topic.PLANS -> 265f
        Topic.SHOPPING -> 28f
        Topic.HEALTH -> 0f
        Topic.HOME -> 180f
        Topic.NEWS -> 50f
        Topic.OTHER -> 215f
    }

/**
 * Badge background, then icon. Material You has too few colours for nine topics, so each has its own
 * hue, pulled slightly towards the wallpaper colour.
 */
val Topic.colors: Pair<Color, Color>
    @Composable get() {
        val scheme = MaterialTheme.colorScheme
        val dark = scheme.surface.luminance() < 0.5f
        val saturation = if (this == Topic.OTHER) 0.08f else 0.6f
        val fill = Color.hsl(hue, saturation, if (dark) 0.75f else 0.38f)
        return lerp(fill, scheme.primary, 0.15f) to if (dark) Color(0xFF1B1B1F) else Color.White
    }

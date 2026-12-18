package com.jambreaker.game.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jambreaker.game.Progress
import com.jambreaker.game.model.Level
import com.jambreaker.game.model.Levels

val StarGold = Color(0xFFFFC53D)

@Composable
fun Stars(count: Int, size: Int) {
    Row {
        repeat(3) { i ->
            Icon(
                if (i < count) Icons.Filled.Star else Icons.Outlined.StarOutline,
                contentDescription = null,
                tint = if (i < count) StarGold else MaterialTheme.colorScheme.outline,
                modifier = Modifier.size(size.dp),
            )
        }
    }
}

@Composable
fun LevelSelectScreen(
    progress: Progress,
    selectedPack: Int,
    onSelectPack: (Int) -> Unit,
    onPlay: (Level) -> Unit,
) {
    val pack = Levels.packs[selectedPack]
    val totalStars = Levels.packs.sumOf { p -> p.levels.sumOf { progress.stars(it) } }
    val maxStars = Levels.packs.sumOf { it.levels.size } * 3

    Column(Modifier.fillMaxSize().systemBarsPadding()) {
        Column(Modifier.padding(start = 20.dp, end = 20.dp, top = 24.dp, bottom = 12.dp)) {
            Text("Jam Breaker", fontSize = 34.sp, fontWeight = FontWeight.Black)
            Spacer(Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Star, contentDescription = null, tint = StarGold, modifier = Modifier.size(18.dp))
                Text(
                    " $totalStars / $maxStars stars",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        ScrollableTabRow(selectedTabIndex = selectedPack, edgePadding = 12.dp) {
            Levels.packs.forEach { p ->
                val done = p.levels.count { progress.best(it) != null }
                Tab(
                    selected = p.index == selectedPack,
                    onClick = { onSelectPack(p.index) },
                    text = {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(p.name, fontWeight = FontWeight.SemiBold)
                            Text("$done/${p.levels.size}", fontSize = 11.sp)
                        }
                    },
                )
            }
        }

        LazyVerticalGrid(
            columns = GridCells.Fixed(5),
            contentPadding = PaddingValues(16.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(pack.levels, key = { it.number }) { level ->
                LevelTile(level, progress, onPlay)
            }
        }
    }
}

@Composable
private fun LevelTile(level: Level, progress: Progress, onPlay: (Level) -> Unit) {
    val unlocked = progress.isUnlocked(level)
    val stars = progress.stars(level)
    val solved = progress.best(level) != null
    val bg = when {
        !unlocked -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f)
        solved -> MaterialTheme.colorScheme.primaryContainer
        else -> MaterialTheme.colorScheme.surfaceVariant
    }
    Box(
        Modifier
            .aspectRatio(0.85f)
            .clip(RoundedCornerShape(14.dp))
            .background(bg)
            .clickable(enabled = unlocked) { onPlay(level) },
        contentAlignment = Alignment.Center,
    ) {
        if (!unlocked) {
            Icon(
                Icons.Filled.Lock,
                contentDescription = "Locked",
                tint = MaterialTheme.colorScheme.outline,
                modifier = Modifier.size(20.dp),
            )
        } else {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(level.number.toString(), fontSize = 20.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(2.dp))
                Stars(count = stars, size = 11)
            }
        }
    }
}

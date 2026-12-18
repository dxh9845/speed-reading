package com.jambreaker.game.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.jambreaker.game.GameState
import com.jambreaker.game.Progress
import com.jambreaker.game.model.Level
import com.jambreaker.game.model.Levels
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun GameScreen(
    level: Level,
    progress: Progress,
    onBack: () -> Unit,
    onPlay: (Level) -> Unit,
) {
    val game = remember(level) { GameState(level) }
    var showWin by remember(level) { mutableStateOf(false) }
    var thinking by remember(level) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val best = progress.best(level)
    val packName = Levels.packs[level.pack].name

    LaunchedEffect(game.solved) {
        if (game.solved) progress.record(level, game.moves)
    }

    Box(Modifier.fillMaxSize().systemBarsPadding()) {
        Column(
            Modifier.fillMaxSize().padding(horizontal = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to levels")
                }
                Column(Modifier.weight(1f)) {
                    Text("Level ${level.number}", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text(packName, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Stars(count = progress.stars(level), size = 20)
            }

            Spacer(Modifier.height(16.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Stat("Moves", game.moves.toString(), highlight = true)
                Stat("Par", level.optimal.toString())
                Stat("Best", best?.toString() ?: "–")
            }

            Spacer(Modifier.weight(1f))
            Board(
                game = game,
                onExited = { showWin = true },
                modifier = Modifier.fillMaxWidth().widthIn(max = 520.dp).testTag("board"),
            )
            Spacer(Modifier.weight(1f))

            Text(
                "Slide the cars to clear a path for the red car to the exit.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(12.dp))
            Row(
                Modifier.fillMaxWidth().padding(bottom = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ActionButton("Undo", Icons.AutoMirrored.Filled.Undo, enabled = game.canUndo, Modifier.weight(1f)) {
                    game.undo()
                }
                ActionButton("Restart", Icons.Filled.Refresh, enabled = game.moves > 0 && !game.solved, Modifier.weight(1f)) {
                    game.restart()
                }
                ActionButton("Hint", Icons.Filled.Lightbulb, enabled = !thinking && !game.solved, Modifier.weight(1f)) {
                    thinking = true
                    scope.launch {
                        val move = withContext(Dispatchers.Default) { game.computeHint() }
                        game.showHint(move)
                        thinking = false
                    }
                }
            }
        }

        AnimatedVisibility(
            visible = showWin,
            enter = fadeIn() + scaleIn(initialScale = 0.85f),
            exit = fadeOut(),
        ) {
            Box(
                Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.55f)),
                contentAlignment = Alignment.Center,
            ) {
                WinCard(
                    moves = game.moves,
                    level = level,
                    onReplay = { showWin = false; game.restart() },
                    onLevels = onBack,
                    onNext = level.next()?.let { next -> { onPlay(next) } },
                )
            }
        }
    }
}

@Composable
private fun Stat(label: String, value: String, highlight: Boolean = false) {
    Column(
        Modifier
            .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(14.dp))
            .padding(horizontal = 18.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(label.uppercase(), fontSize = 11.sp, letterSpacing = 1.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            value,
            fontSize = 22.sp,
            fontWeight = FontWeight.Bold,
            color = if (highlight) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
        )
    }
}

@Composable
private fun ActionButton(
    label: String,
    icon: ImageVector,
    enabled: Boolean,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    FilledTonalButton(onClick = onClick, enabled = enabled, modifier = modifier.height(52.dp)) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(6.dp))
        Text(label)
    }
}

@Composable
private fun WinCard(
    moves: Int,
    level: Level,
    onReplay: () -> Unit,
    onLevels: () -> Unit,
    onNext: (() -> Unit)?,
) {
    val stars = level.stars(moves)
    Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        modifier = Modifier.padding(32.dp),
    ) {
        Column(Modifier.padding(28.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                when (stars) { 3 -> "Perfect!"; 2 -> "Great job!"; else -> "Cleared!" },
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold,
            )
            Spacer(Modifier.height(12.dp))
            Stars(count = stars, size = 40)
            Spacer(Modifier.height(12.dp))
            Text("Solved in $moves moves", style = MaterialTheme.typography.bodyLarge)
            Text(
                if (moves <= level.optimal) "That's the fewest possible!" else "Par is ${level.optimal} — can you match it?",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(20.dp))
            if (onNext != null) {
                Button(onClick = onNext, modifier = Modifier.fillMaxWidth().height(50.dp)) { Text("Next level") }
                Spacer(Modifier.height(8.dp))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = onReplay) { Text("Replay") }
                OutlinedButton(onClick = onLevels) { Text("Levels") }
            }
        }
    }
}

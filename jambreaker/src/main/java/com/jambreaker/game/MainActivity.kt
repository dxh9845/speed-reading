package com.jambreaker.game

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import com.jambreaker.game.model.Levels
import com.jambreaker.game.ui.GameScreen
import com.jambreaker.game.ui.LevelSelectScreen

private val GameColors = darkColorScheme(
    primary = Color(0xFFFF6B5E),
    onPrimary = Color(0xFF3A0905),
    primaryContainer = Color(0xFF4A2A2C),
    onPrimaryContainer = Color(0xFFFFDAD5),
    secondaryContainer = Color(0xFF353A45),
    onSecondaryContainer = Color(0xFFE3E6EE),
    background = Color(0xFF15171C),
    surface = Color(0xFF1D2027),
    surfaceVariant = Color(0xFF282C35),
    onSurfaceVariant = Color(0xFFA9AFBC),
    outline = Color(0xFF5A606D),
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val progress = Progress(applicationContext)
        setContent {
            MaterialTheme(colorScheme = GameColors) {
                Surface(color = MaterialTheme.colorScheme.background) {
                    var pack by rememberSaveable { mutableIntStateOf(0) }
                    // -1 means the level select screen is showing.
                    var levelNumber by rememberSaveable { mutableIntStateOf(-1) }
                    val level = remember(pack, levelNumber) {
                        Levels.packs[pack].levels.getOrNull(levelNumber - 1)
                    }

                    if (level == null) {
                        LevelSelectScreen(
                            progress = progress,
                            selectedPack = pack,
                            onSelectPack = { pack = it },
                            onPlay = { pack = it.pack; levelNumber = it.number },
                        )
                    } else {
                        BackHandler { levelNumber = -1 }
                        GameScreen(
                            level = level,
                            progress = progress,
                            onBack = { levelNumber = -1 },
                            onPlay = { pack = it.pack; levelNumber = it.number },
                        )
                    }
                }
            }
        }
    }
}

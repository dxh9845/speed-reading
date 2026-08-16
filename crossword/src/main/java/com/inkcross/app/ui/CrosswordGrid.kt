package com.inkcross.app.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.inkcross.app.data.Settings
import com.inkcross.app.ink.CellInk
import com.inkcross.app.ink.CrosswordGridView
import com.inkcross.app.ink.GridColors
import com.inkcross.app.ink.PenMode
import com.inkcross.app.model.Cursor
import com.inkcross.app.model.Puzzle
import com.inkcross.app.model.SolveState

/**
 * Hosts the hand-drawn grid inside Compose.
 *
 * The view keeps its own zoom and the ink currently on it, so the puzzle is only handed
 * over when it actually changes — reassigning it would throw away that state on every
 * recomposition.
 */
@Composable
fun CrosswordGrid(
    puzzle: Puzzle,
    state: SolveState,
    cursor: Cursor,
    penMode: PenMode,
    settings: Settings,
    colors: GridColors,
    onCellTapped: (Int) -> Unit,
    onHover: (Int?) -> Unit,
    onErase: (Int) -> Unit,
    onInk: (List<CellInk>) -> Unit,
    onLetterTyped: (Char) -> Unit,
    onBackspace: () -> Unit,
    onArrow: (Int, Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    AndroidView(
        modifier = modifier,
        factory = { context -> CrosswordGridView(context) },
        update = { view ->
            view.onCellTapped = onCellTapped
            view.onHoverCell = onHover
            view.onEraseCell = onErase
            view.onInkSettled = onInk
            view.onLetterTyped = onLetterTyped
            view.onBackspace = onBackspace
            view.onArrowKey = onArrow

            if (view.puzzle !== puzzle) view.puzzle = puzzle
            view.state = state
            view.cursor = cursor
            view.penMode = penMode
            view.colors = colors
            view.stylusOnlyWriting = settings.stylusOnlyWriting
            view.inkSettleMillis = settings.inkSettleMillis
        },
    )
}

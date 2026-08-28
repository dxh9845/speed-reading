# InkCross

An Android crossword app built for a stylus. Import a puzzle from a file, a link, or an
open dataset, then solve it by writing the letters straight onto the grid with your S Pen.

## Writing with the pen

The grid is a custom `View` rather than a Compose canvas, because solving with a pen needs
the parts of a touch event Compose smooths away.

| Feature | How it works |
| --- | --- |
| **Handwriting** | Strokes are collected as you write and grouped by the square each one was written in. Once the pen rests for a moment (0.35–1.2s, your choice) each square's strokes go to ML Kit's on-device digital ink recognizer and the letter appears. Write a whole word across several squares in one pass — each letter lands where you wrote it. |
| **Eraser** | Flip the S Pen over, or hold its side button, and swipe across squares to clear them. Ink still waiting to be recognised is erased with the square it was written on. |
| **Hover** | The S Pen reports its position before it touches the screen, so hovering over a square highlights it and previews that entry's clue. The preview waits for the pen to settle over one entry — a pen sweeping across the grid would otherwise flick the bar through every clue it passed — and clears the moment the pen leaves. |
| **Palm rejection** | With *pen writes, finger selects* on (the default), only the stylus draws. A palm, or a finger, selects squares and pans — it never leaves ink. |
| **Pressure** | Stroke weight follows pen pressure, so the ink looks like ink. |
| **Pen taps** | A tap with the pen selects a square; tapping the selected square switches between across and down. |
| **Low latency** | Unbuffered event dispatch is requested on pen-down, and the in-between points Android batches into each move event are used, so ink keeps up with a fast hand. |
| **Zoom** | Pinch to zoom into a dense grid; drag with two fingers, or one finger while zoomed, to pan. |

Handwriting recognition uses a language pack that ML Kit downloads once and then runs
offline. Until it arrives — or on a device without Play Services — the app says so and the
on-screen A–Z pad, the hardware keyboard, and the rebus dialog all still work.

## Importing puzzles

Four formats are read, detected by content rather than by file extension:

| Format | Where it comes from |
| --- | --- |
| `.puz` | Across Lite, the binary format most crossword downloads use. Circled squares (`GEXT`) and rebus squares (`GRBS`/`RTBL`) are read; locked puzzles are refused with an explanation. |
| `.xd` | The [xd corpus](https://github.com/century-arcade/xd) text format — metadata, grid and clues as plain UTF-8. Both the blank-line and `## Section` layouts, plus rebus, circled and shaded squares, and clue markup. |
| `.ipuz` | The open iPuz JSON standard, including the `ipuz(...)` wrapper some sites serve. |
| `.json` | The flat `size`/`grid`/`gridnums`/`clues` shape used by the crossword corpora published on GitHub. |

Puzzles can come from:

- **A file** on the device, through the system picker
- **A link** to a puzzle file anywhere
- **An open dataset** — the app browses a public GitHub repository's folders and imports
  the puzzle you pick. It ships pointing at the xd project's repository, and you can point
  it at any other repository of puzzle files by entering `owner/repo` or pasting a GitHub
  folder link. The xd project's full corpus is published at [xd.saul.pw](https://xd.saul.pw/);
  download a set of `.xd` files and they import from the file picker too.
- **Another app** — puzzle files opened or shared from a browser or file manager
- **Two built-in samples**, so there is something to write on immediately

Everything imported is parsed once, stored on the device, and reopened where you left off.
Progress, the clock, checked squares and revealed squares all persist.

## Solving

- The current clue sits in a bar directly under the grid, next to the writing hand rather
  than across the screen from it, with arrows to either side for the previous and next
  entry and a tap to switch between across and down. The bar is a fixed height whatever the
  clue's length, so the grid never re-measures and the squares stay put under the pen; a
  clue too long to fit scrolls inside it
- Check or reveal a square, an entry, or the whole puzzle; wrong squares are marked and the
  mark clears when you write over them
- Optional check-as-you-go, which marks a square the moment it goes in wrong
- Next/previous entry, skipping the ones already finished
- A clue list for jumping straight to an entry
- Rebus squares, for puzzles that pack a word into one square
- A clock that stops when the last square goes in

## Building

```
./gradlew :crossword:assembleDebug     # APK at crossword/build/outputs/apk/debug/
./gradlew :crossword:test              # parser, grid and ink tests
```

The format readers, grid numbering, cursor rules and stroke-to-square assignment are all
plain Kotlin with no Android dependencies, and are covered by the unit tests — including
checks that the two bundled sample puzzles really are valid crosswords.

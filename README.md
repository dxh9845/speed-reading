# SpeedRead

An Android speed-reading app. Feed it a PDF, a text file, or pasted text and it
paces you through the content with your choice of focus mode, speed, and
highlighting.

## Features

**Three focus modes**

| Mode | What it does |
| --- | --- |
| **RSVP** | Words flash one chunk at a time at a fixed focal point. The optimal-recognition-point (ORP) letter is tinted and pinned to the center crosshair, so your eyes never move. |
| **Highlight** | The full text stays on screen while a moving highlight sweeps through it at your reading speed, auto-scrolling as it goes. Tap any word to jump there. |
| **Bionic** | Like Highlight, but the first ~45% of each word is bolded to give your eyes strong anchor points, with the rest of the text dimmed. |

**Variable speed and chunking**

- 100–1000 WPM, adjustable live from a slider or ±25 steps
- 1–4 words per flash; chunks never split across clause/sentence boundaries
- Smart pacing: automatic extra dwell time at sentence and paragraph ends,
  commas, long words, and numbers — the places comprehension breaks down at speed
- Skip forward/back by sentence, scrub anywhere with the progress slider,
  estimated minutes remaining

**Input sources**

- **PDF** — text is extracted with [PdfBox-Android](https://github.com/TomRoush/PdfBox-Android)
  (text-based PDFs; scanned/image-only PDFs need OCR first)
- **Text files** — plain text, Markdown, etc. via the system file picker
- **Paste** — read anything on your clipboard
- **Share/Open with** — share text to SpeedRead from any app, or open
  PDF/text files with it directly
- A built-in sample document to try the modes

Reading preferences (speed, mode, chunk size, pacing, guides, text size)
persist across launches via DataStore.

## Building

Requirements: JDK 17+ and the Android SDK (Android Studio installs both).

```bash
./gradlew assembleDebug        # APK at app/build/outputs/apk/debug/app-debug.apk
./gradlew test                 # run the unit tests
./gradlew installDebug         # install on a connected device
```

Or just open the project in Android Studio and press Run.

CI builds a debug APK on every push — grab it from the **Actions** tab
(`speedread-debug-apk` artifact).

- Min SDK 26 (Android 8.0), target SDK 35
- Kotlin 2.0, Jetpack Compose (Material 3), no other UI frameworks

## How it works

```
app/src/main/java/com/speedreading/app/
├── MainActivity.kt          # single activity, home ⇄ reader navigation, share intents
├── reader/
│   ├── Tokenizer.kt         # normalizes raw text → tokens with sentence/clause/paragraph
│   │                        #   flags, paragraph map, and chunking
│   ├── Pacing.kt            # per-chunk display time, ORP index, bionic bold lengths
│   └── ReaderViewModel.kt   # playback loop, seeking, settings, document loading
├── pdf/DocumentLoader.kt    # PDF/text extraction from SAF URIs
├── data/SettingsRepository.kt  # DataStore-backed reader preferences
└── ui/                      # Compose screens (home, reader, controls, settings)
```

The reading engine (`Tokenizer`, `Pacing`) is pure Kotlin with no Android
dependencies, and is covered by JVM unit tests in `app/src/test`.

The playback loop is a coroutine that shows a chunk, waits
`Pacing.chunkDelayMs()` (base interval from WPM plus smart-pacing bonuses),
and advances. Changing chunk size re-chunks the document while keeping your
place; changing speed or mode applies immediately.

---

# Jam Breaker (game)

The `jambreaker/` module is a separate app: a sliding-car puzzle game. Slide cars
and trucks along their lanes to clear a path for the red car to the exit.

- 120 levels in four packs (Beginner 4–9 moves, Intermediate 10–16, Advanced
  17–23, Expert 24–38). Each level was made by a solver-backed generator, and a unit
  test checks that every level can be solved in exactly its listed par.
- Drag to slide, with collision limits and snapping, plus undo, restart, and a hint
  (a BFS solver shows the next optimal move).
- Stars for solving at or near par; best scores are saved on the device. Each level
  unlocks when you finish the one before it.

```bash
./gradlew :jambreaker:assembleRelease   # small optimized APK, debug-signed so it can be sideloaded
./gradlew :jambreaker:test              # model and level tests
```

CI uploads the game as the `jambreaker-apk` artifact.

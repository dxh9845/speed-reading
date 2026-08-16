# SpeedRead

An Android speed-reading app. Feed it a PDF, a text file, or pasted text and it
paces you through the content with your choice of focus mode, speed, and
highlighting.

> This repository holds two apps. Alongside SpeedRead (`app/`) is
> **[InkCross](crossword/README.md)** (`crossword/`), a crossword app for the S Pen:
> import a puzzle from a file, a link, or an open dataset, then write the answers onto
> the grid with the stylus.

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
./gradlew :app:assembleDebug   # APK at app/build/outputs/apk/debug/app-debug.apk
./gradlew test                 # run the unit tests for both apps
./gradlew :app:installDebug    # install on a connected device
```

Or just open the project in Android Studio and press Run. The crossword app builds the
same way with `:crossword` in place of `:app`.

CI builds a debug APK for each app on every push — grab them from the **Actions** tab
(`speedread-debug-apk` and `inkcross-debug-apk` artifacts).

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

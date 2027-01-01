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

## Also in this repo: Magpie, a rooftop stealth game

`heist/` is a separate app, *Magpie: The Moonstone Job*: a cel-shaded 3D stealth
platformer in the spirit of the PS2 classics. Sneak, double jump, glide, walk
wires, swing on hooks, lift guards' pockets, then rob the museum and run for it.

```bash
./gradlew :heist:installDebug      # build and install on a connected phone
cd heist/tests && node --test      # game rules and level checks, no device needed
```

Guards see by light: street lamps (breakable) give you away, shadow and hiding
places cover you. Hounds, whistling scouts, armoured brutes and stone-throwing
slingers hunt together, check hiding places and wake friends they find knocked out.
Combat has combos, counters, dodge rolls and dive attacks.

The job runs over six chapters: the city, the gallery, a clockwork vault, a timed
rooftop dash, the roof of a moving train and a three-phase boss. Wall runs, wall
kicks, air dashes and wire grinds build *flow*, which raises top speed. Each chapter
has Ghost, Untouched and Swift medals, and there are three difficulty levels.

There are three control schemes, switchable from the pause menu: **Buttons**, **Swipe**
(tap to jump, drag to look, push gently to sneak) and **One thumb** (steer, and the
magpie jumps, glides and leaps by itself, in portrait too).

CI uploads it as the `magpie-debug-apk` artifact. The game is plain JavaScript and
[three.js](https://threejs.org) in `heist/src/main/assets/www`, with no bundler, and
`MainActivity.kt` is a full-screen offline WebView around it. To play on a computer,
serve that folder with any static web server.

| File | What's in it |
| --- | --- |
| `level.js` | The whole city as data: buildings, wires, guards, loot |
| `player.js`, `guards.js`, `physics.js` | Rules and AI, independent of rendering |
| `stages.js`, `sets.js`, `baron.js` | The vault, train and boss deck, their scenery, and the boss |
| `game.js` | Missions, camera, HUD, shop, saves |
| `city.js`, `models.js`, `toon.js`, `audio.js` | Look and sound, all generated in code |

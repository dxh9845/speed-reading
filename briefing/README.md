# Briefing

A personal, sideloaded Android app (built for a Galaxy S26 Ultra) that reads your message apps and
gives you a short list of what needs you. All AI runs on the phone with Gemini Nano, and the app has
no internet permission.

## How it works

```
notifications (all day) ─┐
                         ├─> encrypted store ─> one AI call per conversation ─> sorted in code ─> briefing
"Brief me" opens your   ─┘
chosen apps and reads them
```

1. **Notifications.** `NotificationListener` saves messages from the apps you chose as they arrive.
2. **Driving apps.** Tap **Brief me** and `ScreenReaderService`, an accessibility service, opens each
   app you switched on, reads the inbox, optionally opens a few conversations, and returns.
3. **Summaries.** With Briefing back in front, Gemini Nano gives each conversation a category, a
   one-sentence summary, and up to three actions, or none.

It reads on-screen *text* instead of recording video. Text is more accurate, much smaller, and
doesn't need Android's screen-recording prompt on every run.

### What it can do in another app

Launch it, scroll it, press Back, and tap an inbox row if **Conversations to open** isn't "None".
There is no code to type or to tap buttons. It skips rows marked as adverts and rows with switches,
stops if another app comes to the front, and shows a Stop button throughout.

Opening a conversation marks it as read and may send a read receipt, so it is off by default.

## Setting up

1. Install the APK, then open **Settings** in the app.
2. Turn on **Notification access** and **Screen reading**. If a switch is greyed out, open App info,
   then ⋮, then **Allow restricted settings**.
3. Download the AI model if it isn't ready.
4. For each app, choose whether to collect notifications, read the screen, or both.
5. In Android's settings, set Briefing's battery use to **Unrestricted**, so Samsung doesn't stop it.

## Tuning an app

Each app in Settings has two boxes:

- **Notes for the AI** are added to the prompt for that app. Saving new notes redoes its summaries on
  the next run. They guide the summaries, not how Briefing moves around the app.
- **Never show text containing** is applied in code, so it always works. Use it for things such as
  Signal's "enter PIN" prompt.

Each conversation also gets a topic, such as Work or Money, with its own icon. Filter by topic at the
top of the briefing. Tap a card's icon to change its topic, and Briefing remembers it for that
conversation. Card colours show what to do, using your wallpaper's Material You palette.

Swipe a card away, or tap **Done**, to dismiss it. It comes back if a new message arrives.

## Building

```bash
./gradlew :briefing:assembleDebug        # briefing/build/outputs/apk/debug/briefing-debug.apk
./gradlew :briefing:testDebugUnitTest
./gradlew :briefing:connectedDebugAndroidTest   # drives a pretend chat app; use an emulator
```

`connectedDebugAndroidTest` uninstalls Briefing when it finishes, which deletes its settings.

An APK only installs over another one signed with the same key. Debug keys differ between computers,
and each CI run makes a new one, so keep building in one place if you want to keep your settings. The
AI model belongs to Android's AICore, so it doesn't live in the app's own data.

The build fails if any library adds the `INTERNET` permission.

## Code

| Path | What it does |
|---|---|
| `core/ScreenParser.kt` | Finds inbox rows and message text on any app's screen |
| `core/Triage.kt` | Prompt, answer checking, retry and quota rules |
| `core/Briefing.kt` | De-duplication, expiry, priority people, sorting |
| `capture/` | Notification listener and app driver |
| `ai/GeminiNano.kt` | ML Kit Prompt API |
| `data/Vault.kt` | Encrypted storage |

`core/` is plain Kotlin and covered by unit tests.

## Known limits

- Row detection is generic, not tuned per app. Apps that draw their own screens may give little text.
- Apps can hide content from accessibility services. Briefing doesn't try to get around that.
- Your own messages are recognised by sitting on the right of the screen, which is a guess.
- Unread, advert and time labels are recognised in English only.
- Gemini Nano can misjudge a message. Everything it ignores can still be viewed, and **Original**
  shows the text behind any summary.

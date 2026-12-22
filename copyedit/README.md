# Red Pen

Copy edit Google Docs with a stylus. Mark up the page the way you would on paper, check the list of
edits, and send them to the document as suggestions, direct edits and comments.

## The marks

| Draw | To |
| --- | --- |
| A line or scribble through words | Delete them |
| A caret (`^` under the line or `v` over it) | Insert text there |
| A loop round words | Replace them, comment on them, or delete them |
| Eraser end, or side button held | Remove marks you cross |
| Tap on a mark | Change or remove it |

Marks snap to whole words when they mostly cover one. Fingers scroll; the hand button lets a finger or
a passive stylus draw instead. Handwriting is converted to text on the device. The language model for
it downloads the first time you write, so do that once while online.

## Writing new text

Press the pencil button and write straight onto the page. When you pause, the writing is converted and
shown for you to check. Writing on a line inserts words at that point; writing in the space between
paragraphs, or below the text, adds a new paragraph. Several written lines are joined into one
paragraph; use the ¶ button to break them up. Press the pencil again to go back to marking.

## Sending

Nothing reaches Google until you press **Send** in the review list. There you also choose between
**Suggest** (the default) and **Edit directly**, which is remembered for each document. Unsent edits
are saved on the device, and a document you have opened before can be marked up offline.

If the document changes in the meantime, each edit is matched to its paragraph again before sending.
Edits whose paragraph changed are flagged and held back.

## Setting up Google access

You can try the pen on the built-in practice page without this. To open real documents, Google needs
to know about your copy of the app. This is free and is done once:

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the
   **Google Docs API** and the **Google Drive API** (the second is for the file picker).
2. Set up the OAuth consent screen (Google Auth Platform) as **External**, leave it in **Testing**, and
   add your own Google account as a test user. Add the scopes
   `https://www.googleapis.com/auth/documents` and
   `https://www.googleapis.com/auth/drive.metadata.readonly`. The second lets the picker list file
   names; it cannot open or change files, and is only asked for when you first use the picker.
3. Create an OAuth client of type **Android** with package name `com.redpen.app` and the SHA-1 of the
   key that signs your build:

   ```bash
   keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android
   ```

There is no key or client ID to put in the code. If sign-in fails because the build isn't recognised,
the app shows the package name and SHA-1 to register.

Then build and install with `./gradlew :copyedit:installDebug`, and choose a document from Google
Drive, paste its link, or share the link to Red Pen from another app.

**Using APKs from GitHub Actions:** each run signs with a throwaway key, which Google will refuse. Add
a repository secret named `DEBUG_KEYSTORE_BASE64` holding `base64 -w0 ~/.android/debug.keystore` to
sign them with yours.

## Limits

- Body text and tables in every tab can be edited. Headers, footers and footnotes are not shown.
- Images, chips and footnote marks appear as placeholders and can't be deleted.
- An edit stays within one paragraph; joining two paragraphs has to be done in Google Docs.

## How it works

`core/` is plain Kotlin, tested on the JVM:

- `DocParser`: turns the API response into paragraphs whose characters line up with Docs indices
- `StrokeInterpreter`: turns a pen stroke and the laid-out lines into a mark
- `Edits`: merging, spacing, and finding edits again after the document changes
- `BatchBuilder`: turns edits into one `documents.batchUpdate`, pinned to the revision it was built for

`PenFlowTest` drives the real screen with stylus events under Robolectric. Set `SCREENSHOT_DIR` to keep
screenshots from it.

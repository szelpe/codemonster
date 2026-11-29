# Notes for agents working on Code Monster

## The monster's voice is recorded: re-record it after changing text

The lesson bubble speaks recorded clips from `audio/<language>/`. Each clip's
file name is a hash of the words it says, so a line whose words changed has no
recording and the monster stays quiet for it.

**After changing any text the monster says, record the audio again:**

- a lesson `message` in `codemonster-lessons.js`
- `congratsMessage` in `codemonster-i18n.js`
- the way bubble text is turned into words (`speakable` in `codemonster-voice.js`)

```sh
cd tools/voice
npm install          # first time only; also needs ffmpeg on the PATH
npm run record       # records only the lines that have no clip yet
npm run check        # lists lines with no clip, and fails if there are any
```

Commit the new `.webm` files and the updated `audio/<language>/clips.js`.
Delete clips for text that is gone with `npm run record -- --prune`.

The voice settings (Kokoro voice `am_santa`, speed 0.85, Opus 24 kbps) are in
`tools/voice/voice.json`. After changing them, delete `audio/<language>/*.webm`
and record everything again, so the monster doesn't change voice halfway through.

Only English is recorded for now. German and Japanese have no clips, so the
monster stays quiet in those languages. Typo hints and cheers are not spoken.

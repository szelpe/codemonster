# Notes for agents working on Code Monster

## The monster's voice is recorded: re-record it after changing text

The lesson bubble speaks recorded clips from `audio/<language>/`. Each clip's
file name is a hash of the words it says, so a line whose words changed has no
recording and the monster stays quiet for it.

**After changing any text the monster says, record the audio again:**

- a lesson `message` in `codemonster-lessons.js`
- `congratsMessage` in `codemonster-i18n.js`
- the way bubble text is turned into words (`speakable` and the symbol names
  in `codemonster-voice.js`)

```sh
cd tools/voice
npm install                  # first time only; also needs ffmpeg on the PATH
npm run record -- --estimate # how many lines and ElevenLabs credits it would use
npm run record               # records only the lines that have no clip yet
npm run check                # lists lines with no clip, and fails if there are any
```

Commit the new `.webm` files and the updated `audio/<language>/clips.js`.
Delete clips for text that is gone with `npm run record -- --prune`.

Each language has its own voice in `tools/voice/voice.json`:

- **English:** Kokoro `am_santa`, speed 0.85. Free, and runs on this computer.
- **Hungarian and Dutch:** ElevenLabs `eleven_v4` with the designed monster
  voice `e2EroTPmffXPc9Pf0VyN`. Uses about one ElevenLabs credit per character,
  so check `--estimate` before a big run. The key is `ELEVENLABS_API_KEY` in the
  repo's `.env` (git ignores it; `npx @elevenlabs/cli onboard init` makes it).
  Never commit the key or put it in the game.

After changing a language's voice, delete `audio/<language>/*.webm` and record
that language again, so the monster doesn't change voice halfway through.

German and Japanese have no voice yet, so the monster stays quiet in those
languages. Typo hints and cheers are not spoken. A new language needs a voice
in `voice.json` and a `<script src=audio/<language>/clips.js>` tag in
`index.html`.

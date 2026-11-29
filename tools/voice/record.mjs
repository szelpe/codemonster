// Records the monster's voice for the lesson bubbles into
// audio/<lang>/<id>.webm (Opus), and writes the list of recorded clips to
// audio/<lang>/clips.js for the game. Each language has its own voice in
// voice.json: Kokoro (free, runs on this computer) or ElevenLabs (cloud,
// uses credits).
//
//   npm run record                       record every line that has no clip yet
//   npm run record -- --lang hu          only one language (en, de, jp, hu, nl)
//   npm run record -- --lessons 0-9      only lessons 0 to 9 (numbers start at 0)
//   npm run record -- --estimate         say how many characters it would send, and stop
//   npm run check                        list lines with no clip; fails if any
//   npm run record -- --prune            also delete clips no line uses any more
//
// A clip's file name is a hash of the words it says, so after editing a line
// only that line is recorded again. After changing a language's voice in
// voice.json, delete audio/<lang>/*.webm and record that language again.
//
// The ElevenLabs key comes from ELEVENLABS_API_KEY, in tools/voice/.env or
// the repo's .env (git ignores both). ElevenLabs uses about one credit per
// character; --estimate tells you how many first.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const voice = require(path.join(root, 'codemonster-voice.js'));
const settings = JSON.parse(fs.readFileSync(path.join(here, 'voice.json'), 'utf8'));
for (const envFile of [path.join(here, '.env'), path.join(root, '.env')]) {
	if (fs.existsSync(envFile)) { process.loadEnvFile(envFile); }
}

// ---------- arguments ----------
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
	const i = args.indexOf(name);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const langs = option('--lang', null) ? [option('--lang')] : Object.keys(settings.voices);
for (const lang of langs) {
	if (!settings.voices[lang]) { console.error(`No voice for ${lang} in voice.json.`); process.exit(2); }
}
const range = option('--lessons', null);
const check = flag('--check');
const prune = flag('--prune');
const estimate = flag('--estimate');

// ---------- the lines the monster says ----------
function loadScript(file, names) {
	const context = { window: {} };
	vm.createContext(context);
	vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8') + '\n;' +
		names.map((n) => `this.${n} = ${n};`).join(''), context);
	return context;
}
const { lessons } = loadScript('codemonster-lessons.js', ['lessons']);
const { congratsMessage } = loadScript('codemonster-i18n.js', ['congratsMessage']);

let first = 0, last = lessons.length - 1;
if (range) {
	const m = /^(\d+)(?:-(\d+))?$/.exec(range);
	if (!m) { console.error('--lessons takes a number or a range like 0-9'); process.exit(2); }
	first = +m[1];
	last = m[2] != null ? +m[2] : first;
}

function linesFor(lang) {
	const all = [];
	lessons.forEach((lesson, i) => {
		if (lesson.message && lesson.message[lang]) { all.push({ label: 'lesson ' + i, html: lesson.message[lang], lesson: i }); }
	});
	if (congratsMessage[lang]) { all.push({ label: 'congrats', html: congratsMessage[lang] }); }
	for (const line of all) {
		line.lang = lang;
		line.text = voice.speakable(line.html, lang);
		line.id = voice.clipId(line.text);
	}
	// The line the kid heard just before, for voices that use it as
	// context (it isn't spoken, it helps the start of the line sound right)
	all.forEach((line, i) => {
		if (line.lesson > 0 && all[i - 1] && all[i - 1].lesson === line.lesson - 1) { line.previous = all[i - 1].text; }
	});
	return all.filter((l) => l.text);
}
const dirFor = (lang) => path.join(root, 'audio', lang);
const clipFile = (line) => path.join(dirFor(line.lang), line.id + '.webm');

const all = {}, missing = [];
for (const lang of langs) {
	all[lang] = linesFor(lang);
	fs.mkdirSync(dirFor(lang), { recursive: true });
	for (const line of all[lang]) {
		const wanted = line.lesson == null || (line.lesson >= first && line.lesson <= last);
		if (wanted && !fs.existsSync(clipFile(line))) { missing.push(line); }
	}
}

// ---------- --check ----------
if (check) {
	let gaps = 0;
	for (const lang of langs) {
		const none = all[lang].filter((l) => !fs.existsSync(clipFile(l)));
		writeClipList(lang);
		gaps += none.length;
		if (!none.length) { console.log(`All ${all[lang].length} ${lang} lines have a recording.`); continue; }
		console.log(`${none.length} of ${all[lang].length} ${lang} lines have no recording:`);
		for (const l of none) { console.log(`  ${l.label}: ${l.text}`); }
	}
	process.exit(gaps ? 1 : 0);
}

// ---------- --estimate ----------
const characters = missing.reduce((n, l) => n + l.text.length, 0);
if (estimate) {
	let credits = 0;
	for (const lang of langs) {
		const m = missing.filter((l) => l.lang === lang);
		const chars = m.reduce((n, l) => n + l.text.length, 0);
		const v = settings.voices[lang];
		if (v.provider === 'elevenlabs') { credits += chars; }
		console.log(`${lang} (${v.provider} ${v.voice}): ${m.length} lines, ${chars} characters to record`);
	}
	console.log(`About ${credits} ElevenLabs credits. Kokoro is free.`);
	process.exit(0);
}

// ---------- the voices ----------
const LANG_CODE = { en: 'en', de: 'de', jp: 'ja', hu: 'hu', nl: 'nl' };

// Each returns an audio file (any format ffmpeg reads) for one line
const providers = {
	kokoro: {
		concurrency: 1,
		tts: null,
		async speak(line, v, tmpFile) {
			if (!this.tts) {
				const { KokoroTTS } = await import('kokoro-js');
				console.log(`Loading Kokoro (${v.dtype})…`);
				this.tts = await KokoroTTS.from_pretrained(v.model, { dtype: v.dtype, device: 'cpu' });
			}
			const audio = await this.tts.generate(line.text, { voice: v.voice, speed: v.speed });
			await audio.save(tmpFile + '.wav');
			return tmpFile + '.wav';
		},
	},
	elevenlabs: {
		async speak(line, v, tmpFile) {
			fs.writeFileSync(tmpFile + '.mp3', await elevenlabs(line, v));
			return tmpFile + '.mp3';
		},
	},
};

async function elevenlabs(line, v) {
	const key = process.env.ELEVENLABS_API_KEY;
	if (!key) { throw new Error('ELEVENLABS_API_KEY is not set. Put it in .env (npx @elevenlabs/cli onboard init does that).'); }
	const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(v.voice)}?output_format=mp3_44100_128`;
	for (let attempt = 1; ; attempt++) {
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
			body: JSON.stringify({
				text: line.text,
				model_id: v.model,
				language_code: LANG_CODE[line.lang],
				voice_settings: v.settings,
				previous_text: v.previousText && line.previous ? line.previous : undefined,
			}),
		});
		if (res.ok) { return Buffer.from(await res.arrayBuffer()); }
		const body = (await res.text().catch(() => '')).slice(0, 300);
		// Too many at once, or a hiccup on their side: wait and try again
		if ((res.status === 429 || res.status >= 500) && attempt < 5) {
			await new Promise((r) => setTimeout(r, 2000 * attempt));
			continue;
		}
		throw new Error(`ElevenLabs HTTP ${res.status}: ${body}`);
	}
}

if (missing.length) {
	const ffmpeg = process.env.FFMPEG || 'ffmpeg';
	try { execFileSync(ffmpeg, ['-version'], { stdio: 'ignore' }); } catch (e) {
		console.error('ffmpeg is needed to make the Opus files. Install it or set FFMPEG to its path.');
		process.exit(2);
	}
	console.log(`Recording ${missing.length} lines, ${characters} characters…`);
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-voice-'));
	const t0 = Date.now();
	const failures = [];
	let done = 0;
	// One language at a time. ElevenLabs takes a couple of lines at once
	// (within its concurrency limits); Kokoro runs one at a time here.
	for (const lang of langs) {
		const v = settings.voices[lang];
		const provider = providers[v.provider];
		if (!provider) { failures.push(`${lang}: unknown provider ${v.provider}`); continue; }
		const queue = missing.filter((l) => l.lang === lang);
		let stop = false;
		const worker = async () => {
			while (queue.length && !stop) {
				const line = queue.shift();
				try {
					const audio = await provider.speak(line, v, path.join(tmp, line.lang + '-' + line.id));
					// The final file appears in one step, so a stopped run never
					// leaves half a clip behind
					const part = clipFile(line) + '.part.webm';
					execFileSync(ffmpeg, ['-loglevel', 'error', '-y', '-i', audio,
						'-ac', '1', '-c:a', 'libopus', '-b:a', settings.bitrate, '-application', 'voip', part]);
					fs.renameSync(part, clipFile(line));
					fs.rmSync(audio);
					console.log(`[${++done}/${missing.length}] ${line.lang} ${line.label}: ${line.text}`);
				} catch (err) {
					failures.push(`${line.lang} ${line.label}: ${err.message}`);
					if (/is not set|HTTP 401|HTTP 402|quota/i.test(err.message)) { stop = true; }
				}
			}
		};
		await Promise.all(Array.from({ length: provider.concurrency || settings.concurrency || 2 }, worker));
	}
	fs.rmSync(tmp, { recursive: true, force: true });
	console.log(`Recorded ${done} lines in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
	if (failures.length) {
		console.log(`${failures.length} line(s) failed; run it again to retry them:`);
		for (const f of failures.slice(0, 10)) { console.log('  ' + f); }
		process.exitCode = 1;
	}
} else {
	console.log('Nothing new to record.');
}

// ---------- --prune ----------
if (prune) {
	for (const lang of langs) {
		const used = new Set(all[lang].map((l) => l.id));
		for (const f of fs.readdirSync(dirFor(lang))) {
			if (f.endsWith('.webm') && (f.includes('.part.') || !used.has(f.slice(0, -5)))) {
				fs.rmSync(path.join(dirFor(lang), f));
				console.log(`Deleted unused ${lang}/${f}`);
			}
		}
	}
}

for (const lang of langs) { writeClipList(lang); }

// The game only asks for clips in this list, so a line with no recording
// stays quiet instead of asking the server for a file that isn't there.
function writeClipList(lang) {
	const dir = dirFor(lang);
	const ids = fs.readdirSync(dir).filter((f) => f.endsWith('.webm') && !f.includes('.part.')).map((f) => f.slice(0, -5)).sort();
	fs.writeFileSync(path.join(dir, 'clips.js'),
		'// Made by tools/voice/record.mjs. Do not edit.\n' +
		`CodeMonsterVoice.addClips(${JSON.stringify(lang)}, ${JSON.stringify(ids)});\n`);
	const size = ids.reduce((s, id) => s + fs.statSync(path.join(dir, id + '.webm')).size, 0);
	console.log(`${ids.length} ${lang} clips, ${(size / 1048576).toFixed(1)} MB.`);
}

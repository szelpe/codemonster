// Records the monster's voice for the lesson bubbles with Kokoro, on this
// computer, into audio/<lang>/<id>.webm (Opus), and writes the list of
// recorded clips to audio/<lang>/clips.js for the game.
//
//   npm run record                 record every line that has no clip yet
//   npm run record -- --lessons 0-9  only lessons 0 to 9 (numbers start at 0)
//   npm run check                  list lines with no clip; fails if any
//   npm run record -- --prune      also delete clips no line uses any more
//
// A clip's file name is a hash of the words it says, so after editing a line
// only that line is recorded again. The voice settings are in voice.json;
// after changing them, delete audio/<lang>/*.webm and record everything again.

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

// ---------- arguments ----------
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
	const i = args.indexOf(name);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const lang = option('--lang', 'en');
const range = option('--lessons', null);
const check = flag('--check');
const prune = flag('--prune');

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

// Every line in the game, and the ones this run should record
const all = [];
lessons.forEach((lesson, i) => {
	if (lesson.message && lesson.message[lang]) { all.push({ label: 'lesson ' + i, html: lesson.message[lang], lesson: i }); }
});
if (congratsMessage[lang]) { all.push({ label: 'congrats', html: congratsMessage[lang] }); }
for (const line of all) {
	line.text = voice.speakable(line.html, lang);
	line.id = voice.clipId(line.text);
}
const wanted = all.filter((l) => l.text && (l.lesson == null || (l.lesson >= first && l.lesson <= last)));

const outDir = path.join(root, 'audio', lang);
fs.mkdirSync(outDir, { recursive: true });
const clipFile = (id) => path.join(outDir, id + '.webm');
const missing = wanted.filter((l) => !fs.existsSync(clipFile(l.id)));

// ---------- --check ----------
if (check) {
	const allMissing = all.filter((l) => l.text && !fs.existsSync(clipFile(l.id)));
	writeClipList();
	if (!allMissing.length) { console.log(`All ${all.length} ${lang} lines have a recording.`); process.exit(0); }
	console.log(`${allMissing.length} of ${all.length} ${lang} lines have no recording:`);
	for (const l of allMissing) { console.log(`  ${l.label}: ${l.text}`); }
	process.exit(1);
}

// ---------- record ----------
if (missing.length) {
	const ffmpeg = process.env.FFMPEG || 'ffmpeg';
	try { execFileSync(ffmpeg, ['-version'], { stdio: 'ignore' }); } catch (e) {
		console.error('ffmpeg is needed to make the Opus files. Install it or set FFMPEG to its path.');
		process.exit(2);
	}
	const { KokoroTTS } = await import('kokoro-js');
	console.log(`Loading Kokoro (${settings.dtype})…`);
	const tts = await KokoroTTS.from_pretrained(settings.model, { dtype: settings.dtype, device: 'cpu' });
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-voice-'));
	const t0 = Date.now();
	let seconds = 0;
	for (const [n, line] of missing.entries()) {
		const audio = await tts.generate(line.text, { voice: settings.voice, speed: settings.speed });
		const wav = path.join(tmp, line.id + '.wav');
		await audio.save(wav);
		execFileSync(ffmpeg, ['-loglevel', 'error', '-y', '-i', wav,
			'-ac', '1', '-c:a', 'libopus', '-b:a', settings.bitrate, '-application', 'voip',
			clipFile(line.id)]);
		fs.rmSync(wav);
		seconds += audio.audio.length / audio.sampling_rate;
		console.log(`[${n + 1}/${missing.length}] ${line.label}: ${line.text}`);
	}
	fs.rmSync(tmp, { recursive: true, force: true });
	console.log(`Recorded ${seconds.toFixed(0)} s of speech in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
} else {
	console.log('Nothing new to record.');
}

// ---------- --prune ----------
if (prune) {
	const used = new Set(all.map((l) => l.id));
	for (const f of fs.readdirSync(outDir)) {
		if (f.endsWith('.webm') && !used.has(f.slice(0, -5))) {
			fs.rmSync(path.join(outDir, f));
			console.log('Deleted unused ' + f);
		}
	}
}

writeClipList();

// The game only asks for clips in this list, so a line with no recording
// stays quiet instead of asking the server for a file that isn't there.
function writeClipList() {
	const ids = fs.readdirSync(outDir).filter((f) => f.endsWith('.webm')).map((f) => f.slice(0, -5)).sort();
	fs.writeFileSync(path.join(outDir, 'clips.js'),
		'// Made by tools/voice/record.mjs. Do not edit.\n' +
		`CodeMonsterVoice.addClips(${JSON.stringify(lang)}, ${JSON.stringify(ids)});\n`);
	const size = ids.reduce((s, id) => s + fs.statSync(clipFile(id)).size, 0);
	console.log(`${ids.length} ${lang} clips, ${(size / 1048576).toFixed(1)} MB.`);
}

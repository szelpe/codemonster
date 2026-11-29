// Makes sample clips of the same lesson lines with cloud voices (ElevenLabs,
// Mistral), so playground/cloud-voices.html can play them side by side.
// Only for choosing a voice: the game never calls these services.
//
//   npm run compare                       make every sample that's missing
//   npm run compare -- --only mistral-preset   only one candidate (see compare.json)
//   npm run compare -- --force            make them all again
//   npm run compare -- --voices elevenlabs     list the voices on your account
//   npm run compare -- --voices mistral --lang hu
//
// API keys go in tools/voice/.env or the repo's .env (git ignores both):
//   ELEVENLABS_API_KEY=...
//   MISTRAL_API_KEY=...

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const voice = require(path.join(root, 'codemonster-voice.js'));
const config = JSON.parse(fs.readFileSync(path.join(here, 'compare.json'), 'utf8'));
// Keys come from tools/voice/.env or the repo's .env (where `elevenlabs
// onboard` puts its key); both are ignored by git.
for (const envFile of [path.join(here, '.env'), path.join(root, '.env')]) {
	if (fs.existsSync(envFile)) { process.loadEnvFile(envFile); }
}

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const force = args.includes('--force');
const only = option('--only');
const outDir = path.join(root, 'playground', 'voice-compare');

// ---------- the lines ----------
// A language missing from this checkout (say, Dutch before the translation
// is merged) is read from the branch in compare.json's "lessonsRef".
function loadVars(source, names) {
	const context = { window: {} };
	vm.createContext(context);
	vm.runInContext(source + '\n;' + names.map((n) => `this.${n} = ${n};`).join(''), context);
	return context;
}
function readSource(file, fromRef) {
	if (!fromRef) { return fs.readFileSync(path.join(root, file), 'utf8'); }
	try {
		return execFileSync('git', ['show', fromRef + ':' + file], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
	} catch (e) {
		return null;
	}
}
function linesFor(lang) {
	for (const ref of [null, config.lessonsRef]) {
		const lessonsSrc = readSource('codemonster-lessons.js', ref);
		const i18nSrc = readSource('codemonster-i18n.js', ref);
		if (!lessonsSrc || !i18nSrc) { continue; }
		const { lessons } = loadVars(lessonsSrc, ['lessons']);
		const { congratsMessage } = loadVars(i18nSrc, ['congratsMessage']);
		if (!lessons[0].message[lang]) { continue; }
		const lines = config.lessons.map((i) => ({ key: 'lesson' + i, label: 'Lesson ' + i, html: lessons[i].message[lang] }));
		if (config.congrats && congratsMessage[lang]) { lines.push({ key: 'congrats', label: 'Congrats', html: congratsMessage[lang] }); }
		return lines.map((l) => ({ ...l, text: voice.speakable(l.html, lang) }));
	}
	return null;
}

// ---------- providers ----------
const LANG_CODE = { en: 'en', nl: 'nl', hu: 'hu', de: 'de', jp: 'ja' };

function needKey(name) {
	if (!process.env[name]) { throw new Error(`${name} is not set. Put it in tools/voice/.env`); }
	return process.env[name];
}
const voiceFor = (c, lang) => (typeof c.voice === 'object' && c.voice ? c.voice[lang] : c.voice);

async function check(res, what) {
	if (res.ok) { return res; }
	const body = await res.text().catch(() => '');
	throw new Error(`${what} failed: HTTP ${res.status} ${body.slice(0, 300)}`);
}

const providers = {
	elevenlabs: {
		async speak(c, lang, text) {
			const id = voiceFor(c, lang);
			if (!id) { throw new Error('no voice for ' + lang); }
			const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_128`;
			const res = await check(await fetch(url, {
				method: 'POST',
				headers: { 'xi-api-key': needKey('ELEVENLABS_API_KEY'), 'Content-Type': 'application/json' },
				body: JSON.stringify({ text, model_id: c.model, language_code: LANG_CODE[lang], voice_settings: c.settings }),
			}), 'ElevenLabs');
			return Buffer.from(await res.arrayBuffer());
		},
		async voices(lang) {
			const out = [];
			let token = null;
			do {
				const q = new URLSearchParams({ page_size: '100' });
				if (lang) { q.set('language', LANG_CODE[lang] || lang); }
				if (token) { q.set('next_page_token', token); }
				const res = await check(await fetch('https://api.elevenlabs.io/v2/voices?' + q, {
					headers: { 'xi-api-key': needKey('ELEVENLABS_API_KEY') },
				}), 'ElevenLabs voices');
				const json = await res.json();
				for (const v of json.voices) { out.push(`${v.voice_id}  ${v.name}  (${v.category}${v.labels ? ', ' + Object.values(v.labels).join(', ') : ''})`); }
				token = json.has_more ? json.next_page_token : null;
			} while (token);
			return out;
		},
	},
	mistral: {
		async speak(c, lang, text) {
			const body = { model: c.model, input: text, response_format: 'mp3' };
			if (c.refAudio) {
				const file = path.resolve(here, c.refAudio);
				if (!fs.existsSync(file)) { throw new Error(`reference clip ${path.relative(root, file)} is missing`); }
				body.ref_audio = fs.readFileSync(file).toString('base64');
			} else {
				body.voice_id = voiceFor(c, lang);
				if (!body.voice_id) { throw new Error('no voice for ' + lang); }
			}
			const res = await check(await fetch('https://api.mistral.ai/v1/audio/speech', {
				method: 'POST',
				headers: { Authorization: 'Bearer ' + needKey('MISTRAL_API_KEY'), 'Content-Type': 'application/json' },
				body: JSON.stringify(body),
			}), 'Mistral');
			const json = await res.json();
			return Buffer.from(json.audio_data, 'base64');
		},
		async voices(lang) {
			const q = new URLSearchParams({ type: 'preset', page_size: '100' });
			if (lang) { q.set('language', LANG_CODE[lang] || lang); }
			const res = await check(await fetch('https://api.mistral.ai/v1/audio/voices?' + q, {
				headers: { Authorization: 'Bearer ' + needKey('MISTRAL_API_KEY') },
			}), 'Mistral voices');
			const json = await res.json();
			const list = json.data || json.voices || json.items || [];
			return list.map((v) => `${v.id || v.voice_id}  ${v.name || ''}  ${JSON.stringify(v.languages || v.language || '')}`);
		},
	},
};

// ---------- --voices ----------
const listFor = option('--voices');
if (listFor) {
	const p = providers[listFor];
	if (!p) { console.error('--voices takes elevenlabs or mistral'); process.exit(2); }
	for (const line of await p.voices(option('--lang'))) { console.log(line); }
	process.exit(0);
}

// ---------- make the samples ----------
fs.mkdirSync(outDir, { recursive: true });
const manifestFile = path.join(outDir, 'manifest.js');
const candidates = config.candidates.filter((c) => !only || c.id === only);
const lines = {};
for (const lang of config.languages) {
	lines[lang] = linesFor(lang);
	if (!lines[lang]) { console.log(`No ${lang} lesson text found (not here, nor on ${config.lessonsRef}). Skipping ${lang}.`); }
}

const failures = [];
for (const c of candidates) {
	const provider = providers[c.provider];
	for (const lang of config.languages) {
		for (const line of lines[lang] || []) {
			const file = path.join(outDir, c.id, `${lang}-${line.key}.mp3`);
			if (!force && fs.existsSync(file)) { continue; }
			try {
				const audio = await provider.speak(c, lang, line.text);
				fs.mkdirSync(path.dirname(file), { recursive: true });
				fs.writeFileSync(file, audio);
				console.log(`${c.id} ${lang} ${line.key}: ${line.text}`);
			} catch (err) {
				failures.push(`${c.id} ${lang} ${line.key}: ${err.message}`);
				// One missing key or reference clip fails every line the same way
				if (/is not set|is missing/.test(err.message)) { break; }
			}
		}
	}
}

// The page reads this to know which lines and samples exist
const files = {};
for (const c of config.candidates) {
	files[c.id] = {};
	for (const lang of config.languages) {
		for (const line of lines[lang] || []) {
			const rel = `${c.id}/${lang}-${line.key}.mp3`;
			if (fs.existsSync(path.join(outDir, rel))) { files[c.id][`${lang}-${line.key}`] = 'voice-compare/' + rel; }
		}
	}
}
fs.writeFileSync(manifestFile, '// Made by tools/voice/compare.mjs. Do not edit.\nwindow.VOICE_COMPARE = ' + JSON.stringify({
	made: new Date().toISOString(),
	languages: config.languages,
	lines,
	candidates: config.candidates.map(({ id, provider, label, model, voice, price, notes, refAudio, settings }) =>
		({ id, provider, label, model, voice, price, notes, refAudio, settings })),
	files,
}, null, 1) + ';\n');

const made = Object.values(files).reduce((n, f) => n + Object.keys(f).length, 0);
console.log(`${made} samples in playground/voice-compare/.`);
if (failures.length) {
	console.log(`\n${failures.length} problem(s):`);
	for (const f of failures) { console.log('  ' + f); }
	process.exitCode = 1;
}

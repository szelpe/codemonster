// The monster's voice. Lesson lines are recorded ahead of time by
// tools/voice (see AGENTS.md) into audio/<language>/<id>.webm, where the id
// is a hash of the words he says. This file is shared by the game and the
// recording tool, so both turn bubble HTML into the same words.
//
//   CodeMonsterVoice.speakable(html, 'en')  // words to say, or '' for nothing
//   CodeMonsterVoice.clipId('Hello!')        // file name without .webm
//   CodeMonsterVoice.addClips('en', [...])   // from audio/en/clips.js
//   CodeMonsterVoice.hasClip('en', html)
//   CodeMonsterVoice.say('en', [html, ...], { onStart, onEnd, onBlocked })
//   CodeMonsterVoice.preload('en', html)
//   CodeMonsterVoice.stop()
var CodeMonsterVoice = (function () {
	'use strict';

	// Code chips are read out as words: fillRect() -> "fill rect"
	var SYMBOLS = {
		en: { '(': 'open bracket', ')': 'close bracket', '{': 'curly bracket', '}': 'closing curly bracket',
			';': 'semicolon', '"': 'quote mark', "'": 'quote mark', ',': 'comma', '.': 'dot',
			'=': 'equals', '+': 'plus', '-': 'minus', '*': 'times', '/': 'slash',
			'[': 'square bracket', ']': 'closing square bracket', '<': 'less than', '>': 'greater than' },
		de: { '//': 'zwei Schrägstriche', '||': 'oder', '&&': 'und', '%': 'modulo', '[]': 'leere eckige Klammern', '(': 'Klammer auf', ')': 'Klammer zu', '{': 'geschweifte Klammer auf', '}': 'geschweifte Klammer zu',
			';': 'Strichpunkt', '"': 'Anführungszeichen', "'": 'Anführungszeichen', ',': 'Komma', '.': 'Punkt',
			'=': 'ist gleich', '+': 'plus', '-': 'minus', '*': 'mal', '/': 'Schrägstrich',
			'[': 'eckige Klammer auf', ']': 'eckige Klammer zu', '<': 'kleiner als', '>': 'größer als' },
		jp: { '//': 'スラッシュふたつ', '||': 'または', '&&': 'かつ', '%': 'あまり', '[]': 'からのかくかっこ', '(': 'かっこ', ')': 'かっことじ', '{': 'なみかっこ', '}': 'なみかっことじ',
			';': 'セミコロン', '"': 'ダブルクォート', "'": 'クォート', ',': 'カンマ', '.': 'ドット',
			'=': 'イコール', '+': 'プラス', '-': 'マイナス', '*': 'かける', '/': 'スラッシュ',
			'[': 'かくかっこ', ']': 'かくかっことじ', '<': 'しょうなり', '>': 'だいなり' },
		hu: { '//': 'két per jel', '||': 'vagy', '&&': 'és', '%': 'maradék', '[]': 'üres szögletes zárójel', '(': 'nyitó zárójel', ')': 'záró zárójel', '{': 'nyitó kapcsos zárójel', '}': 'záró kapcsos zárójel',
			';': 'pontosvessző', '"': 'idézőjel', "'": 'aposztróf', ',': 'vessző', '.': 'pont',
			'=': 'egyenlő', '+': 'plusz', '-': 'mínusz', '*': 'szorozva', '/': 'per jel',
			'[': 'nyitó szögletes zárójel', ']': 'záró szögletes zárójel', '<': 'kisebb mint', '>': 'nagyobb mint' },
		nl: { '//': 'twee schuine strepen', '||': 'of', '&&': 'en', '%': 'modulo', '[]': 'lege blokhaken', '(': 'haakje openen', ')': 'haakje sluiten', '{': 'accolade openen', '}': 'accolade sluiten',
			';': 'puntkomma', '"': 'aanhalingsteken', "'": 'apostrof', ',': 'komma', '.': 'punt',
			'=': 'is gelijk aan', '+': 'plus', '-': 'min', '*': 'keer', '/': 'schuine streep',
			'[': 'blokhaak openen', ']': 'blokhaak sluiten', '<': 'kleiner dan', '>': 'groter dan' }
	};
	var ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

	function decode(text) {
		return text.replace(/&(#?\w+);/g, function (m, name) {
			if (ENTITIES[name] != null) { return ENTITIES[name]; }
			if (name.charAt(0) === '#') { return String.fromCharCode(parseInt(name.slice(1), 10)); }
			return m;
		});
	}

	function sayCode(code, lang) {
		code = decode(code).replace(/\s+/g, ' ').trim();
		var symbols = SYMBOLS[lang] || SYMBOLS.en;
		if (symbols[code]) { return symbols[code]; }
		return code
			.replace(/\(\)$/, '')                // fillRect() -> fillRect
			.replace(/([a-z])([A-Z])/g, '$1 $2') // fillRect -> fill Rect
			.replace(/[._]/g, ' ')
			.toLowerCase();
	}

	// Plain string work (no DOM), so the recording tool can use it in Node
	function speakable(html, lang) {
		return decode(String(html || '')
			.replace(/<(span class=["']?tutor-code["']?|code)[^>]*>([\s\S]*?)<\/(span|code)>/gi, function (m, tag, code) {
				return ' ' + sayCode(code.replace(/<[^>]*>/g, ''), lang) + ' ';
			})
			.replace(/<br\s*\/?>/gi, ' ')
			.replace(/<[^>]*>/g, ''))
			.replace(/[()（）★…]/g, ' ')
			.replace(/\s+/g, ' ')
			.trim();
	}

	// cyrb53: a small, fast hash; the same in every browser and in Node
	function clipId(text) {
		var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
		for (var i = 0; i < text.length; i++) {
			var ch = text.charCodeAt(i);
			h1 = Math.imul(h1 ^ ch, 2654435761);
			h2 = Math.imul(h2 ^ ch, 1597334677);
		}
		h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
		h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
		var n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
		return ('00000000000000' + n.toString(16)).slice(-14);
	}

	// ---------- browser playback ----------
	var clips = {};      // lang -> { id: true }
	var base = 'audio/';
	var player = null;   // the one <audio> that speaks; new speech stops the old
	var preloaded = {};  // url -> Audio, so the next lesson starts straight away
	var queue = [];
	var handlers = {};
	var token = 0;

	function addClips(lang, ids) {
		var set = clips[lang] || (clips[lang] = {});
		for (var i = 0; i < ids.length; i++) { set[ids[i]] = true; }
	}

	function clipUrl(lang, html) {
		var text = speakable(html, lang);
		if (!text || !clips[lang]) { return null; }
		var id = clipId(text);
		return clips[lang][id] ? base + lang + '/' + id + '.webm' : null;
	}

	function hasClip(lang, html) {
		return !!clipUrl(lang, html);
	}

	function stop() {
		token++;
		queue = [];
		if (player) {
			player.onended = player.onerror = null;
			player.pause();
		}
		if (handlers.onEnd) {
			var end = handlers.onEnd;
			handlers = {};
			end();
		}
	}

	function playNext(mine) {
		if (mine !== token) { return; }
		var url = queue.shift();
		if (!url) {
			var end = handlers.onEnd;
			handlers = {};
			if (end) { end(); }
			return;
		}
		player = player || new Audio();
		player.src = url;
		player.onended = function () { playNext(mine); };
		player.onerror = function () { playNext(mine); };
		var started = player.play();
		if (started && started.then) {
			started.then(function () {
				if (mine === token && handlers.onStart) { handlers.onStart(player); }
			}, function (err) {
				if (mine !== token) { return; }
				// Browsers don't let a page talk before the kid has clicked
				// something. Stay quiet and let the speaker button invite a tap.
				var blocked = err && err.name === 'NotAllowedError' && handlers.onBlocked;
				queue = [];
				var end = handlers.onEnd;
				handlers = {};
				if (blocked) { blocked(); }
				if (end) { end(); }
			});
		} else if (handlers.onStart) {
			handlers.onStart(player);
		}
	}

	// Says each piece of HTML in turn. Returns false when there is nothing
	// recorded to say (for example in a language without recordings).
	function say(lang, htmls, opts) {
		stop();
		queue = [];
		for (var i = 0; i < htmls.length; i++) {
			var url = clipUrl(lang, htmls[i]);
			if (url) { queue.push(url); }
		}
		if (!queue.length || typeof Audio === 'undefined') { return false; }
		handlers = opts || {};
		playNext(token);
		return true;
	}

	function preload(lang, html) {
		var url = clipUrl(lang, html);
		if (!url || preloaded[url] || typeof Audio === 'undefined') { return; }
		var a = new Audio();
		a.preload = 'auto';
		a.src = url;
		preloaded[url] = a;
	}

	return {
		speakable: speakable,
		clipId: clipId,
		addClips: addClips,
		hasClip: hasClip,
		say: say,
		stop: stop,
		preload: preload,
		setBase: function (path) { base = path; }
	};
})();

if (typeof module !== 'undefined' && module.exports) {
	module.exports = CodeMonsterVoice;
}

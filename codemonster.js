// Copyright 2012 Geeky Ventures

// Language Setting. Default is English unless reading the browser default language gets implemented

var language = availableLanguages[0] || "en";

// Constants
var previewUpdateDelay = 300; // In milliseconds

// Global to hold any pending update of the preview and error state
var updatePreviewTimeout;

// Globals for lesson state
var hiddenCode = "";
var currentLesson = 0;

// Put up a stern warning if the user is running IE8 (Code Monster
// doesn't do IE8)
if ((!window.CanvasRenderingContext2D) ||
	($.browser.msie && parseInt($.browser.version, 10) <= 8)) {
	// We can't create a canvas, so browser don't play that game.
	$('#old-browser-warning').modal( {
		maxWidth: 500,
		overlayClose: true,
	} );
}

// Init the editor
var editorOptions = {
	mode: 'javascript',
	tabSize: 2,
	lineNumbers: true,
	lineWrapping: true,
	onCursorActivity: function() {
		// Wait for a period of inactivity before updating the graphic.
		clearTimeout(updatePreviewTimeout);
		updatePreviewTimeout = setTimeout(function() { updatePreview(true); }, previewUpdateDelay);
	}
};
var editor = 
	CodeMirror.fromTextArea(document.getElementById('code'), editorOptions);

// The animated monster. If its drawing can't be loaded (for example when
// index.html is opened straight from disk), the still picture stays.
var monster = null;
if (window.CodeMonsterAnimator && window.fetch && window.Promise) {
	monster = CodeMonsterAnimator.mount(document.getElementById('tutor-avatar'), { idle: 'breathing' });
	monster.ready.then(function() {
		$('#tutor-avatar').addClass('animated');
	}, function() {
		monster.destroy();
		monster = null;
	});
}

// The monster's voice: he reads the lesson bubble out loud from recorded
// clips (see codemonster-voice.js and AGENTS.md). The speaker button in the
// bubble says it again, and the button by the flags turns his voice off.
var voiceMuted = false;
try { voiceMuted = window.localStorage.codeMonsterMuted === '1'; } catch (e) {}
var speakButton = $('#speak-button');
var soundToggle = $('#sound-toggle');
// The pieces of HTML in the lesson bubble right now (the lesson, maybe a congrats)
var spokenLines = [];
var monsterTalking = false;

function voiceTalking(on) {
	$('#tutor-bubble').toggleClass('speaking', on);
	if (!monster) { return; }
	if (on && !monsterTalking) {
		monsterTalking = true;
		monster.play('fidget', { duration: Infinity }).then(function() { monsterTalking = false; });
	} else if (!on && monsterTalking) {
		monster.stop();
	}
}

function updateSpeakButton() {
	var canSpeak = !voiceMuted && window.CodeMonsterVoice &&
		spokenLines.some(function(line) { return CodeMonsterVoice.hasClip(language, line); });
	$('#tutor-bubble').toggleClass('has-voice', !!canSpeak);
	soundToggle.attr('aria-pressed', String(!voiceMuted));
}

// Says these lines (all of them, or only the new one), stopping whatever
// he was saying. Never waits: the audio plays in the background.
function sayLines(lines) {
	updateSpeakButton();
	if (!window.CodeMonsterVoice) { return; }
	if (voiceMuted) { CodeMonsterVoice.stop(); return; }
	speakButton.removeClass('invite');
	CodeMonsterVoice.say(language, lines, {
		onStart: function() { voiceTalking(true); },
		onEnd: function() { voiceTalking(false); },
		// The browser wants a click before any sound. The speaker button
		// gently bobs to show he has something to say.
		onBlocked: function() { speakButton.addClass('invite'); }
	});
}

// The speaker button sits inside the bubble, and a click on the bubble
// goes to the next lesson, so keep the click to ourselves.
speakButton.mousedown(function(e) { e.stopPropagation(); });
speakButton.click(function(e) {
	e.stopPropagation();
	if ($('#tutor-bubble').hasClass('speaking')) {
		CodeMonsterVoice.stop();
	} else {
		sayLines(spokenLines);
	}
});

soundToggle.click(function() {
	voiceMuted = !voiceMuted;
	try { window.localStorage.codeMonsterMuted = voiceMuted ? '1' : '0'; } catch (e) {}
	sayLines(voiceMuted ? [] : spokenLines);
});

// Errors: when the code has a typo, the monster gently points it out in a
// little bubble of his own, and puts a dot next to the line number.
var errorHint = $('#error-hint');
var errorHintText = $('#error-hint-text');
// Line handle of the line with the dot, or null when no hint is showing
var errorMarkedLine = null;
var errorHintShowing = false;
var errorHintHideTimeout;

function escapeHTML(s) {
	return String(s).replace(/[&<>"]/g, function(ch) {
		return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
	});
}

function pickOne(list) {
	return list[Math.floor(Math.random() * list.length)];
}

// Turns a JSHint error into something a kid can make sense of
function errorHintHTML(error) {
	var hints = errorHintMessages[language];
	if (!hints || typeof jsHintErrorPrompts !== "undefined") {
		// Lessons that bring their own (translated) error prompts keep them
		var errorPrompts = (typeof jsHintErrorPrompts === "undefined") ?
			errorPromptMessages[language] : jsHintErrorPrompts.slice();
		return errorPrompts[0] + " <i>" + escapeHTML(error.evidence || "") + "</i><br />" +
			errorPrompts[1] + " <i>" + escapeHTML(error.reason) + "</i>";
	}
	var code = function(s) { return '<code>' + escapeHTML(s) + '</code>'; };
	var fill = function(template) {
		var args = Array.prototype.slice.call(arguments, 1);
		return template.replace(/\{(\d)\}/g, function(m, i) { return args[i]; });
	};
	var reason = error.reason || "", m, text;
	if ((m = reason.match(/'(.+)' is not defined/))) {
		text = fill(hints.notDefined, code(m[1]));
	} else if (/Unclosed string/.test(reason)) {
		text = fill(hints.unclosedString, code('"'));
	} else if ((m = reason.match(/Expected an identifier and instead saw '(.+?)'/))) {
		text = fill(hints.missingBefore, code(m[1]));
	} else if (/Expected '\)'|to match '\('/.test(reason)) {
		text = fill(hints.parens, code('('), code(')'));
	} else if (/Expected '\}'|Unmatched '\{'|to match '\{'/.test(reason)) {
		text = fill(hints.braces, code('{'), code('}'));
	} else if (/Missing semicolon/.test(reason)) {
		text = fill(hints.semicolon, code(';'));
	} else if ((m = reason.match(/Unexpected '(.+?)'/))) {
		text = fill(hints.unexpected, code(m[1]));
	} else {
		text = fill(hints.fallback, error.line);
	}
	return '<b>' + pickOne(hints.openers) + '</b> ' + text;
}

function popInErrorHint(html, cheering) {
	clearTimeout(errorHintHideTimeout);
	// Sit under the lesson bubble and its tail; a few lessons have a tall one
	var lesson = document.getElementById('tutor-bubble');
	errorHint.css('top', Math.max(112, lesson.offsetTop + lesson.offsetHeight + 20) + 'px');
	errorHintText.html(html);
	errorHint.toggleClass('cheer', !!cheering).removeClass('hide show').show();
	errorHint[0].offsetWidth;  // Restart the pop animation
	errorHint.addClass('show');
}

function popOutErrorHint() {
	clearTimeout(errorHintHideTimeout);
	if (!errorHint.hasClass('show')) { return; }
	errorHint.removeClass('show').addClass('hide');
	errorHintHideTimeout = setTimeout(function() { errorHint.removeClass('hide').hide(); }, 260);
}

function showErrorHint(error) {
	if (errorMarkedLine != null) { editor.clearMarker(errorMarkedLine); }
	errorMarkedLine = editor.setMarker(error.line - 1, '<span class="error-dot">●</span>%N%');
	if (errorHintShowing) {
		errorHintText.html(errorHintHTML(error));
	} else {
		popInErrorHint(errorHintHTML(error));
		if (monster) { monster.setIdle('looking'); }
	}
	errorHintShowing = true;
}

// cheer: true when the kid just fixed the typo themselves
function hideErrorHint(cheer) {
	if (!errorHintShowing) { return; }
	errorHintShowing = false;
	if (errorMarkedLine != null) {
		editor.clearMarker(errorMarkedLine);
		errorMarkedLine = null;
	}
	if (monster) { monster.setIdle('breathing'); }
	if (!cheer) {
		popOutErrorHint();
		return;
	}
	if (monster) { monster.play('bounce'); }
	popInErrorHint(escapeHTML(pickOne(errorHintMessages[language] ?
		errorHintMessages[language].cheers : [congratsMessage[language]])), true);
	errorHintHideTimeout = setTimeout(popOutErrorHint, 1600);
}

// A tap on the hint makes it wiggle, nothing more
errorHint.mousedown(function() {
	if (!errorHint[0].animate) { return; }
	errorHint[0].animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-2.5deg)' },
						  { transform: 'rotate(2.5deg)' }, { transform: 'rotate(0deg)' }],
						 { duration: 400, iterations: 2, composite: 'add' });
});

// Update the preview and the error hint (if any).
// fromTyping: true when this runs because the kid edited the code
function updatePreview(fromTyping) {
    var code = editor.getValue();
	// Semicolons are optional (asi), like in real JavaScript.  The few places
	// where leaving one out really goes wrong get the semicolon hint instead.
    var okay = JSHINT(code, {'undef': true, browser: true, curly: true, asi: true, predef: predefForJSHint});
	var error = asiPitfallError(code) ||
		(okay ? sameLineSemicolonError(code) : JSHINT.errors[0]);
	if (error) {
		// There is an error, but we don't want to show it right away.  Let's give them
		// time to keep typing and fix it.  If there is no typing for a few seconds, then
		// show the hint.  If a hint is already showing, update it straight away.
		var waitTime = errorHintShowing ? 1 : 3000;  // In ms
		clearTimeout(updatePreviewTimeout);
		updatePreviewTimeout = setTimeout(function() { showErrorHint(error); }, waitTime);
		return;
    } else if (additionalSyntaxChecks(code)) {
        // Quietly ignore these errors.  Make we should do more?
        return;
	} else if (errorHintShowing) {
		hideErrorHint(fromTyping === true);
		editor.refresh();  // Workaround for redraw bug in Win7 Chrome w/ graphics card
	}
	// If there is a check whether the kid should be congratulated, run that check
	var lesson = lessons[currentLesson];
	if (lesson.youGotItCheck) {
		if (code.search(lesson.youGotItCheck) >= 0) {
			// Looks like the kid did what they were supposed to do,
			// but only add the congrats if we haven't added it already
			var message = $('#tutor-message').html();
			var congrats;
			congrats = congratsMessage[language];
			if (message.lastIndexOf(congrats) < Math.max(0, message.length - congrats.length)) {
				// This hack checks if the congrats message is already
				// at the end of the string.  It's error prone and
				// ugly, but alternatives (like marking the lesson
				// itself) have other problems (like that the congrats
				// message is gone permanently, even if you go to the
				// lesson and then come back, which isn't the
				// intent). Ultimately, the right thing to do probably
				// is to pull this feature entirely, as it is barely
				// used and probably not worth the complexity.
				changeTutorMessage(message + " " + congrats);
				spokenLines.push(congrats);
				sayLines([congrats]);
			}
		}
	}

	// Now update the preview pane to show what the code does
    var canvasHTML = '<html><body style="margin: 0px;"><canvas id=pane width=400 height=300><\/canvas>'
	canvasHTML += '<script>';
	canvasHTML += hiddenCode;
	var executionLimitedCode = instrumentCodeForInfiniteLoops(code);
	canvasHTML += executionLimitedCode;
    canvasHTML += '<\/script><\/body><\/html>';
    var previewFrame = document.getElementById('preview');
    var preview =  previewFrame.contentDocument ||  previewFrame.contentWindow.document;
	if (preview.stopAnimation) { preview.stopAnimation(); }
	if (preview.stopExecutionMonitor) { preview.stopExecutionMonitor(); }
    preview.open();
    preview.write(canvasHTML);
    preview.close();
}

function missingSemicolonError(code, line) {
	return { line: line, reason: "Missing semicolon.", evidence: code.split(/\r?\n/)[line - 1] };
}

// JavaScript only fills in a missing semicolon at the end of a line, so two
// statements on one line still need one between them.  JSHint's asi option
// lets that slip through, so ask JSHint again without it and keep only the
// complaints with more code after them on the same line.
function sameLineSemicolonError(code) {
	JSHINT(code, {'undef': true, browser: true, curly: true, maxerr: 1e6, predef: predefForJSHint});
	var lines = code.split(/\r?\n/);
	for (var i = 0; i < JSHINT.errors.length; i++) {
		var e = JSHINT.errors[i];
		if (!e || e.reason !== "Missing semicolon.") { continue; }
		var rest = (lines[e.line - 1] || "").slice(e.character - 1).replace(/^\s+/, "");
		if (rest !== "" && !/^(\/\/|\/\*|\})/.test(rest)) {
			return missingSemicolonError(code, e.line);
		}
	}
	return null;
}

// The two ways leaving out semicolons can quietly change what code does:
// - A line that starts with ( or [ gets glued onto the line before it when
//   that line has no semicolon, so  c.fillRect(1, 2, 3, 4)  then
//   [1, 2].forEach(...)  on the next line runs as one broken statement.
//   Point at the line that needs the semicolon.
// - A return at the end of a line returns right there, and whatever is on
//   the next line never runs.
// Strings and comments are skipped with CodeMirror's tokenizer, like in
// instrumentCodeForInfiniteLoops().
function asiPitfallError(code) {
	var mode = CodeMirror.getMode(editorOptions, editorOptions.mode);
	var state = CodeMirror.startState(mode);
	var codeLines = code.split(/\r?\n/);
	var lastToken = null, lastLine = 0;
	for (var i = 0; i < codeLines.length; i++) {
		var stream = new CodeMirror.StringStream(codeLines[i]);
		var first = true;
		while (!stream.eol()) {
			var style = mode.token(stream, state);
			var text = stream.string.slice(stream.start, stream.pos);
			stream.start = stream.pos;
			if (/^\s*$/.test(text) || style == "comment") { continue; }
			if (first && lastToken && lastToken.text == "return" && text != "}" && text != ";") {
				return { line: lastLine, reason: "Line breaking error 'return'.", evidence: codeLines[lastLine - 1] };
			}
			// Keywords are left out: after return, if or else it is not a glue problem
			if (first && (text == "(" || text == "[") && lastToken && lastToken.style != "keyword" &&
				(/^[\w$]/.test(lastToken.text) || lastToken.style == "string" ||
				 lastToken.text == ")" || lastToken.text == "]")) {
				return missingSemicolonError(code, lastLine);
			}
			first = false;
			lastToken = { text: text, style: style };
			lastLine = i + 1;
		}
	}
	return null;
}

function additionalSyntaxChecks(code) {
	// The only additional code syntax check is for a dot followed by
	// a newline, which creates problems in some of the lessons when a
	// kid has partially typed something like "c." when trying to add
	// "c.moveTo"
	// Note: This is obviously a hack, and a dangerous one at that
	// (really should parse the code, not use a regex), but it mostly
	// works in this case (with the exception of some unusual cases,
	// like multiline comments and strings).  Be very careful about
	// adding more checks here, and consider using the parser instead
	// if you do.
    var re = new RegExp(/^\s*c\.\s*$/m);
    return re.test(code);
}

// Instrument the code to reduce accidental infinite loops or
// recursion. Ooo, clever!  This handles a surprisingly common
// student error where they accidentally create an infinite loop.
// If this wasn't here, the result is a browser that hangs and
// one very confused student.
// Warning: This type of instrumenting does get a false positive
// on long animations eventually, but that's not a huge deal.
// Warning: This will not catch infinite loops of the form
//    while (1)
//      doSomething()
// because it only instruments blocks (indicated by brackets {}),
// but that is also not a huge deal.
// Note: This uses the CodeMirror parser (which we already have loaded).  
// Other options are the esprima, uglify, or jshint parsers.
function instrumentCodeForInfiniteLoops(code) {
	var mode = CodeMirror.getMode(editorOptions, editorOptions.mode);
	var state = CodeMirror.startState(mode);
	var codeLines = code.split(/[\r\n]/);
	var bracketPositions = [];
	var pos = 0;
	for (var i = 0; i < codeLines.length; i++) {
		var stream = new CodeMirror.StringStream(codeLines[i]);
		while (!stream.eol()) {
			// We're being a little naughtly here calling token()
			// directly and accessing internal variables of
			// CodeMirror's parser.  This could break if these
			// functions change or names change.
			var style = mode.token(stream, state);
			var substr = stream.string.slice(stream.start, stream.pos);
			// We're looking for opening of blocks.  That will be any '{'
			// that is not part of a hash/object literal.
			if (substr == '{') {
				// The state of the parser will tell us if this is a block
				if (state.lexical.info != "switch") {
					// Ignore switch statements, but instrument all other blocks
					if (state.lexical.prev.type == "block" ||
						state.lexical.prev.type == "form") {
						// We found an open of a block.  Add it to our list
						// so we can instrument it later.
						bracketPositions.push(pos + stream.start + 1);
					}
				}
			}
			stream.start = stream.pos;
		}
		pos += codeLines[i].length + 1;
    }
	// Important that this go in reverse order as to not change the
	// positions of other brackets we might need to instrument.
	for (var i = bracketPositions.length - 1; i >= 0; i--) {
		// Add a simple but effective stop on long running code.
		code = code.slice(0, bracketPositions[i]) + 
			'cmRunStepCount++; if (cmRunStepCount > 1000000) {throw Error("Execution limit exceeded. Infinite loop?");}' +
			code.slice(bracketPositions[i]);
	}

	// Init cmRunStepCount and then also clear the cmRunStepCount every 10
	// seconds to keep long running but perfectly okay animations from
	// eventually stopping.  This isn't ideal -- complex animations
	// that do too much in under 10 seconds will still get stopped,
	// and some infinite loops that take longer than 10 seconds to do
	// a lot of stuff will still be infinite -- but it fixes most
	// cases kids hit, and there isn't an ideal solution here (as in,
	// see the halting problem).
	// The complexity around the clearInterval is because, when the frame is
	// reloaded, it does not clear the setInterval (which is a little surprising),
	// so it is important to clear it manually.
	code = 'var cmRunStepCount = 0;\nvar cmExecMonId = setInterval(function() { cmRunStepCount = 0; }, 10000);\ndocument.stopExecutionMonitor = function() { clearInterval(cmExecMonId); };\n' + code;

	return code;
}

setTimeout(updatePreview, previewUpdateDelay);

// Init the lessons
if (window.localStorage && window.localStorage.codeMonsterCurrentLesson != null) {
	// Ooo, HTML5 storage is fun!  Cookies aren't needed in this case, since
	// the server doesn't care about this data.  Anyway, load the last lesson
	// this person was on, if any.
	data = window.localStorage.codeMonsterCurrentLesson;
	data = parseInt(data, 10);
	if (!isNaN(data) && data >= 0 && data < lessons.length) {
		// We're paranoid, but the data checks out, use it.
		currentLesson = data;
	}
}
// Special functionality to allow teachers to bookmark a particular lesson
if (window.location.hash) {
	var jumpTo = window.location.hash.slice(1);
	// Allow people to jump to lessons (overriding the HTML5 storage) using
	// hash locations in their URL.  This is useful for, for example, teachers.
	for (var i = 0; i < lessons.length; i++) {
		var section = lessons[i].lessonSection;
		if (section && section.indexOf(jumpTo) == 0) {
			currentLesson = i;
			break;
		}
	}
	// Might want to clear the URL, but leave it alone for now
	 // window.location.hash = "";
}
// The Lesson Sections info link requires some special set up since
// the content is generated dynamically
// Warning: There's some gotchas here, this needs to be done with the original
// lessons array (so before initCode(), which modifies that, though maybe
// it shouldn't), and also depends on none of the lesson sections having the
// same name (though it warns if they do).
var data = "";
for (var i = 0; i < lessons.length; i++) {
	var nameUsed = {};
	var section = lessons[i].lessonSection;
	if (section) {
		if (nameUsed[section]) {
			console.log("Warning: Some lesson sections have the same name, that's a problem.");
		} else {
			var jsLambda = "$.modal.close(); jumpToLesson(" + i + "); return false;";
			data += '<li><a href="#' + section[language] + '" onclick="' + jsLambda + '">' + section[language] + '</a>'
			nameUsed[section] = 1;
		}
	}
}
$('#lesson-sections-list').html(data);
initCode();
initLesson();

function initCode(initLessonSection) {
	// These need to be three separate loops because each may stop at
	// a different point
	for (var i = currentLesson; i >= 0; i--) {
		if (lessons[i].code != null) {
			editor.setValue(lessons[i].code);
			break;
		}
	}
	for (var i = currentLesson; i >= 0; i--) {
		if (lessons[i].hiddenCode != null) {
			hiddenCode = lessons[i].hiddenCode;
			break;
		}
	}
	for (var i = currentLesson; i >= 0; i--) {
		if (lessons[i].lessonSection != null) {
			// Copy the lessonSection from the last one 
			// where it was defined
			lessons[currentLesson].lessonSection = lessons[i].lessonSection;
			break;
		}
	}
	for (var i = currentLesson; i >= 0; i--) {
		if (lessons[i].tutorImage != null) {
			// Copy the tutorImage from the last one 
			// where it was defined
			lessons[currentLesson].tutorImage = lessons[i].tutorImage;
			break;
		}
	}
}
	
function nextLesson() {
	currentLesson += 1;
	// Don't advance past the beginning or end
	if (currentLesson >= lessons.length) {
		currentLesson = lessons.length - 1;
	} else if (currentLesson < 0) {
		currentLesson = 0;
	}
	initLesson();
}

function changeTutorMessage(message) {
	// New message with nice transition (plus the fancy transition
	// works around a rendering bug in Google Chrome).
	var tutorMessage = $('#tutor-message');
	tutorMessage.stop(true).fadeTo(50, 0.5, function() {
		tutorMessage.html(message);
		tutorMessage.fadeTo(250, 1.0);
	});
}

function changeLessonSection(name) {
	var lessonSection = $('#lesson-section');
	// Do nothing if the lessonSection is the same
	if (lessonSection.html() == name) { return; }
	// Show the name of the section of lessons with nice transition
	lessonSection.stop(true).fadeTo(50, 0.5, function() {
		lessonSection.html(name);
		lessonSection.fadeTo(250, 1.0);
	});
}

function changeTutorImage(filename) {
	var currentTutorImage = $('#tutor-img');
	var imgPath = imgToURL(filename);
	// Do nothing if the tutor image is the same
	if (currentTutorImage.attr("src") == imgPath) { return }

	// We need to make sure the image is loaded, so change the
	// image in this rather complicated way
	var i = new Image();
	// Very small chance of a race condition here because we wait for the image to load
	// Deal with it by aborting if the tutorImage has changed by the time this is called
	var oldTutorImage = lessons[currentLesson].tutorImage;
	i.onload = function() {
		if (oldTutorImage != lessons[currentLesson].tutorImage) { return }
		// Show the new tutor with a nice transition
		currentTutorImage.stop(true, true).fadeTo(200, 0.7, function() {
			currentTutorImage.attr("src", imgPath);
			currentTutorImage.fadeTo(200, 1.0);
		});
	};
	i.src = imgPath;
}

function initLesson() {
	var lesson = lessons[currentLesson];

	changeTutorMessage(lesson.message[language]);
	spokenLines = [lesson.message[language]];
	sayLines(spokenLines);
	var nextOne = lessons[currentLesson + 1];
	if (nextOne && window.CodeMonsterVoice) {
		CodeMonsterVoice.preload(language, nextOne.message[language]);
	}
	if (lesson.lessonSection != null) {
		// Section names are { en: ..., de: ... } since the lessons were translated
		var section = lesson.lessonSection;
		changeLessonSection(typeof section === 'string' ? section : (section[language] || section.en));
	}
	if (lesson.tutorImage != null) {
		changeTutorImage(tutorImages[lesson.tutorImage - 1]);
	}
	
	if (lesson.hiddenCode != null) {
		// It's important to set this before calling updatePreview 
		// below since it will be used in that code.
		hiddenCode = lesson.hiddenCode;
	}
	if (lesson.code != null) {
		editor.setValue(lesson.code);
	}
	updatePreview();
	if (window.localStorage) {
		// Save progress
		window.localStorage.codeMonsterCurrentLesson = currentLesson;
	}
	updateLessonProgress();
}

// The progress pill under the editor: "12 / 357 · 3%" in the middle, drawn
// once on the grey track and once in white on the green fill, so the label
// reads well whichever part it sits on.
var shownProgressLesson = null;
function updateLessonProgress() {
	var number = currentLesson + 1;
	var percent = Math.floor(number * 100 / lessons.length);
	var label = number + ' / ' + lessons.length + ' · ' + percent + '%';
	var progress = $('#lesson-progress');
	progress.find('.progress-label span').text(label);
	progress.find('.progress-fill').css('width', (number * 100 / lessons.length) + '%');
	progress.attr({
		'title': percent + percentCompletedMessage[language],
		'aria-valuemax': lessons.length,
		'aria-valuenow': number,
		'aria-valuetext': label
	});
	// A soft glow when the kid moves forward
	if (shownProgressLesson != null && currentLesson > shownProgressLesson) {
		progress.removeClass('grew');
		progress[0].offsetWidth;  // Restart the glow
		progress.addClass('grew');
	}
	shownProgressLesson = currentLesson;
}

// Clicking on the monster or his speech advances to the next lesson
$('#tutor-talk').mousedown(nextLesson);
$('#tutor-avatar').mousedown(nextLesson);

// Reset button sets the code back to what it was at the beginning of the lesson
$('#reset-button').click(function() {
	// Briefly clear the code to give visual feedback, then reset it
	editor.setValue("");
	updatePreview();
	setTimeout(function() {initCode(); updatePreview();}, 100);
});

// Jumping to a different lesson resets the code, and briefly
// says what lesson we are on
function jumpToLesson(lessonNum) {
	// Don't allow illegal values
	if (lessonNum < 0) {
		lessonNum = 0;
	} else if (lessonNum >= lessons.length) {
		lessonNum = lessons.length - 1;
	}
	if (currentLesson != lessonNum) {
		// Only update everything if this is a change
		currentLesson = lessonNum;
		initCode();
		initLesson();
		updatePreview();
	}
	// ... but always show the current lesson
	var lessonNum = $('#lesson-number');
	lessonNum.stop(true).fadeOut(50, function() {
		// Bit of a hack, saves the first word of the string (which should be the word "Lesson", 
		// then appends the new lesson number. Done this way for internationalization.
		lessonNum.html(lessonNum.html().split(" ")[0] + " " + (currentLesson+1));
		lessonNum.fadeIn(100).fadeOut(700);
	});
}

// Back button moves back one lesson, resets the code, and briefly
// says what lesson we are on
$('#back-button').click(function() {
	jumpToLesson(currentLesson - 1);
});

// Disable dragging the image (because it can be confusing to the user)
$('#tutor-avatar img').bind('dragstart', function(evt) { evt.preventDefault(); } );

// Selection is disabled in the CSS, but IE9 seems to have bugs that
// still allow it in rare cases.  Here's yet another attempt to
// prevent IE9 from allowing selection of the tutor text.
$('#tutor').bind('selectstart', function(evt) { evt.preventDefault(); } );

// Enable all the info links at the bottom of the page
// We just use modal dialogs for all of them, never leave the page.
$('.info-link').click( function(evt) {
	// Take the html string and convert it into an id
	// (just the lower case version of the string with spaces made into dashes
	var id = $(evt.target).html().toLowerCase().replace(/\s+/g, "-");
	id = "#" + id;
	// Open the modal dialog using the content for that id
	$(id).modal({
		onOpen: function(d) { 
			// We could make these sequential, but they look good in parallel
			d.overlay.fadeIn(300);
			d.container.fadeIn(700);
			d.data.fadeIn(1000);
		},
		onClose: function(d) { 
			d.data.fadeOut(200);
			d.container.fadeOut(200);
			// $.model.close() needs to be called at the end to clean up
			d.overlay.fadeOut(400, $.modal.close);
		},
		maxWidth: 500,
		maxHeight: 700,
		autoResize: true,
		overlayClose: true,
	});
});


function imgToURL(filename) {
	// return "cm/" + filename;
	return filename;
}
// Preload the tutor images
for (var i=0; i < tutorImages.length; i++) {
	(new Image()).src = imgToURL(tutorImages[i]);
}

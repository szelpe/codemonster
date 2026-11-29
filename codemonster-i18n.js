// Some internationalization needed here which is not part of the lesson

var availableLanguages = [ "en", "de", "jp" ];

var congratsMessage = {
  en: "Great, you did it!",
  de: "Klasse gemacht!",
  jp: "やった！"
};

var errorPromptMessages = {
  en: [
    "Oops! Looks like there is a problem where you typed",
    "If it helps, the error may be:"
    ],
  de: [
    "Hmm..es scheint ein Problem mit dem zu geben was du getippt hast",
    "Vielleicht hilft die Fehlermeldung:"
    ],
  jp: [
    "おっと！　ちょっとまちがえたみたいだね。",
    "ここをまちがえているよ:"
    ]
  };

// Friendly hints the monster says in a little bubble when the code has a
// typo. {0} and {1} are filled in with the bit of code to look at.
var errorHintMessages = {
  en: {
    openers: ["Psst!", "Hmm…", "Oopsie!", "Wait a sec!", "Ooh!"],
    notDefined: "I don't know the word {0} yet. Is it spelled just right?",
    unclosedString: "Your words need a closing {0} to tuck them in.",
    missingBefore: "Something is missing right before the {0}. Did a number wander off?",
    parens: "Every {0} needs a buddy {1} to hold hands with!",
    braces: "A curly {0} is waiting for its friend {1}.",
    semicolon: "Almost! Don't forget the little {0} at the end.",
    unexpected: "A {0} snuck in where I didn't expect it.",
    fallback: "Something looks a little wiggly on line {0}. Can you take a peek?",
    cheers: ["Yay, you fixed it!", "Woohoo! Much better!", "You did it!"]
  },
  de: {
    openers: ["Psst!", "Hmm…", "Hoppla!", "Moment mal!", "Oh!"],
    notDefined: "Das Wort {0} kenne ich noch nicht. Ist es richtig geschrieben?",
    unclosedString: "Deine Wörter brauchen am Ende noch ein {0}.",
    missingBefore: "Direkt vor der {0} fehlt etwas. Ist eine Zahl weggelaufen?",
    parens: "Jede Klammer {0} braucht eine Freundin {1} zum Händchenhalten!",
    braces: "Die geschweifte Klammer {0} wartet auf ihre Freundin {1}.",
    semicolon: "Fast geschafft! Vergiss das kleine {0} am Ende nicht.",
    unexpected: "Hier hat sich ein {0} eingeschlichen, das ich nicht erwartet habe.",
    fallback: "In Zeile {0} sieht etwas ein bisschen wackelig aus. Schaust du mal nach?",
    cheers: ["Juhu, du hast es repariert!", "Super, jetzt klappt's!", "Geschafft!"]
  },
  jp: {
    openers: ["ねえねえ！", "うーん…", "おっと！", "ちょっとまって！"],
    notDefined: "{0} ということばは しらないなあ。つづりは あってるかな？",
    unclosedString: "ことばの おわりに {0} を つけてね。",
    missingBefore: "{0} の まえに なにか たりないみたい。かずが にげちゃったかな？",
    parens: "{0} には なかよしの {1} が ひつようだよ！",
    braces: "{0} が ともだちの {1} を まってるよ。",
    semicolon: "あとすこし！ さいごに {0} を わすれないでね。",
    unexpected: "おもってなかった ところに {0} が はいってるよ。",
    fallback: "{0}ぎょうめが ちょっと へんみたい。みてみてね。",
    cheers: ["やったね、なおせたよ！", "すごい！ うまくいったね！"]
  }
};

var percentCompletedMessage = {
  en: "% completed",
  de: "% fertig",
  jp: "% かんせい"
};

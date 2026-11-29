// Some internationalization needed here which is not part of the lesson

var availableLanguages = [ "en", "de", "jp", "hu", "nl" ];

var congratsMessage = {
  en: "Great, you did it!",
  de: "Klasse gemacht!",
  jp: "やった！",
  hu: "Szuper, sikerült!",
  nl: "Goed zo, het is gelukt!"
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
    ],
  hu: [
    "Hoppá! Úgy tűnik, valami nem stimmel ott, ahol gépeltél",
    "Hátha segít, ez lehet a hiba:"
    ],
  nl: [
    "Oeps! Het lijkt erop dat er iets mis is waar je typte",
    "Misschien helpt dit, de fout is misschien:"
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
  },
  hu: {
    openers: ["Pszt!", "Hmm…", "Hoppá!", "Várj csak!", "Ó!"],
    notDefined: "Ezt a szót még nem ismerem: {0}. Pontosan így kell írni?",
    unclosedString: "A szavaidnak kell még a végére egy {0}, hogy betakarja őket.",
    missingBefore: "Valami hiányzik közvetlenül ez előtt: {0}. Elszökött egy szám?",
    parens: "Minden {0} mellé kell egy {1} pajtás, hogy foghassák egymás kezét!",
    braces: "A kapcsos {0} a barátjára, a {1} jelre vár.",
    semicolon: "Majdnem! Ne felejtsd el a kis {0} jelet a végén.",
    unexpected: "Egy {0} besurrant oda, ahol nem számítottam rá.",
    fallback: "Valami kicsit furcsán fest ebben a sorban: {0}. Megnéznéd?",
    cheers: ["Hurrá, kijavítottad!", "Juhú! Így már sokkal jobb!", "Sikerült!"]
  },
  nl: {
    openers: ["Psst!", "Hmm…", "Oeps!", "Wacht even!", "Ooh!"],
    notDefined: "Het woord {0} ken ik nog niet. Heb je het precies goed geschreven?",
    unclosedString: "Je woorden hebben aan het eind nog een {0} nodig om ze in te stoppen.",
    missingBefore: "Er mist iets vlak voor de {0}. Is er een getal weggelopen?",
    parens: "Elke {0} heeft een maatje {1} nodig om elkaars hand vast te houden!",
    braces: "Een krulhaakje {0} wacht op zijn vriendje {1}.",
    semicolon: "Bijna! Vergeet het kleine {0} aan het eind niet.",
    unexpected: "Er is een {0} binnengeslopen waar ik hem niet verwachtte.",
    fallback: "Op regel {0} ziet iets er een beetje wiebelig uit. Kijk je even?",
    cheers: ["Joepie, je hebt het gemaakt!", "Hoera! Veel beter!", "Het is je gelukt!"]
  }
};

var percentCompletedMessage = {
  en: "% completed",
  de: "% fertig",
  jp: "% かんせい",
  hu: "% kész",
  nl: "% klaar"
};

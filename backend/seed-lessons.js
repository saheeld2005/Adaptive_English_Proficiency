// Sample course content used by setup-db.js.
// Each language has units, each unit has lessons, each lesson has 5 exercises.
//
// Exercise types:
//   mcq          pick one option            (answer must be one of the options)
//   fill_blank   type the missing word      (prompt contains ___)
//   word_order   tap the words in order     (answer is the sentence; words are split on spaces)
//   listen_type  hear a sentence, type it   (answer is what the browser reads out)
//   speak        say a sentence out loud    (answer is the sentence to say)
//
// Japanese avoids typed exercises because typing Japanese needs a Japanese keyboard,
// so it uses tiles and multiple choice instead.

const mcq = (prompt, options, answer) => ({ type: 'mcq', section: 'Vocabulary', prompt, options, answer });
const fill = (prompt, answer) => ({ type: 'fill_blank', section: 'Grammar', prompt, answer });
const tiles = (prompt, answer) => ({ type: 'word_order', section: 'Grammar', prompt, answer });
const listen = (answer) => ({ type: 'listen_type', section: 'Listening', prompt: 'Type what you hear', answer });
const speak = (answer) => ({ type: 'speak', section: 'Speaking', prompt: 'Say this sentence', answer });

export const courses = [
  {
    language: 'English',
    units: [
      {
        title: 'Everyday basics',
        level: 'A1',
        lessons: [
          {
            title: 'Greetings',
            exercises: [
              mcq('Which of these is a greeting?', ['Hello', 'Table', 'Yellow', 'Quickly'], 'Hello'),
              fill('I ___ a student.', 'am'),
              tiles('Ask someone for their name', 'What is your name'),
              listen('Good morning'),
              speak('How are you today'),
            ],
          },
          {
            title: 'Numbers and time',
            exercises: [
              mcq('What number comes after nine?', ['ten', 'eight', 'eleven', 'seven'], 'ten'),
              fill('There ___ three apples on the table.', 'are'),
              tiles('Ask what time it is', 'What time is it'),
              listen('See you tomorrow'),
              speak('I have two brothers'),
            ],
          },
        ],
      },
      {
        title: 'Out and about',
        level: 'A2',
        lessons: [
          {
            title: 'At the café',
            exercises: [
              mcq('Which is the polite way to order?', ['Could I have a coffee, please?', 'Give coffee.', 'Coffee now.', 'I coffee want.'], 'Could I have a coffee, please?'),
              fill('Can I pay ___ card?', 'by'),
              tiles('Order a drink politely', 'I would like a cup of tea'),
              listen('The bill, please'),
              speak('Can I have some water please'),
            ],
          },
          {
            title: 'Directions',
            exercises: [
              mcq('The bank is ___ the post office and the school.', ['between', 'among', 'through', 'during'], 'between'),
              fill('The station is next ___ the museum.', 'to'),
              tiles('Ask for directions', 'Where is the train station'),
              listen('It is on your left'),
              speak('Excuse me, where is the bank?'),
            ],
          },
        ],
      },
    ],
  },
  {
    language: 'Spanish',
    units: [
      {
        title: 'Primeros pasos',
        level: 'A1',
        lessons: [
          {
            title: 'Saludos',
            exercises: [
              mcq('What does "Buenos días" mean?', ['Good morning', 'Good night', 'See you later', 'Thank you'], 'Good morning'),
              fill('Yo ___ estudiante. (I am a student.)', 'soy'),
              tiles('Translate: "My name is Ana."', 'Me llamo Ana'),
              listen('Hola, ¿cómo estás?'),
              speak('Mucho gusto'),
            ],
          },
          {
            title: 'La familia',
            exercises: [
              mcq('What does "hermano" mean?', ['brother', 'sister', 'father', 'cousin'], 'brother'),
              fill('Ella ___ mi madre. (She is my mother.)', 'es'),
              tiles('Translate: "I have two sisters."', 'Tengo dos hermanas'),
              listen('Mi padre es profesor'),
              speak('Tengo un hermano'),
            ],
          },
        ],
      },
      {
        title: 'En la ciudad',
        level: 'A2',
        lessons: [
          {
            title: 'En el restaurante',
            exercises: [
              mcq('How do you ask for the bill?', ['La cuenta, por favor', 'El menú, gracias', 'Buenas noches', 'Hasta luego'], 'La cuenta, por favor'),
              fill('Quiero ___ café, por favor. (I want a coffee, please.)', 'un'),
              tiles('Translate: "The food is delicious."', 'La comida está deliciosa'),
              listen('Una mesa para dos'),
              speak('Quiero agua, por favor'),
            ],
          },
          {
            title: 'Direcciones',
            exercises: [
              mcq('What does "a la derecha" mean?', ['to the right', 'to the left', 'straight ahead', 'behind'], 'to the right'),
              fill('¿Dónde ___ la estación? (Where is the station?)', 'está'),
              tiles('Translate: "The bank is near here."', 'El banco está cerca de aquí'),
              listen('Gire a la izquierda'),
              speak('¿Dónde está el museo?'),
            ],
          },
        ],
      },
    ],
  },
  {
    language: 'German',
    units: [
      {
        title: 'Erste Schritte',
        level: 'A1',
        lessons: [
          {
            title: 'Begrüßungen',
            exercises: [
              mcq('What does "Guten Abend" mean?', ['Good evening', 'Good morning', 'Goodbye', 'Good night'], 'Good evening'),
              fill('Ich ___ Anna. (I am Anna.)', 'bin'),
              tiles('Translate: "How are you?"', 'Wie geht es dir'),
              listen('Guten Morgen'),
              speak('Ich heiße Max'),
            ],
          },
          {
            title: 'Essen und Trinken',
            exercises: [
              mcq('What does "das Brot" mean?', ['the bread', 'the butter', 'the water', 'the cheese'], 'the bread'),
              fill('Ich ___ Hunger. (I am hungry.)', 'habe'),
              tiles('Translate: "I drink coffee."', 'Ich trinke Kaffee'),
              listen('Das Wasser ist kalt'),
              speak('Ich esse gern Äpfel'),
            ],
          },
        ],
      },
      {
        title: 'Unterwegs',
        level: 'A2',
        lessons: [
          {
            title: 'Am Bahnhof',
            exercises: [
              mcq('What is "der Bahnhof"?', ['the train station', 'the airport', 'the hospital', 'the market'], 'the train station'),
              fill('Der Zug ___ um acht Uhr ab. (The train leaves at eight.)', 'fährt'),
              tiles('Translate: "Where is platform two?"', 'Wo ist Gleis zwei'),
              listen('Eine Fahrkarte, bitte'),
              speak('Wann kommt der Bus?'),
            ],
          },
          {
            title: 'Einkaufen',
            exercises: [
              mcq('How do you ask "How much does it cost?"', ['Wie viel kostet das?', 'Wo ist das?', 'Was ist das?', 'Wer ist das?'], 'Wie viel kostet das?'),
              fill('Ich möchte zwei Äpfel ___. (I would like to buy two apples.)', 'kaufen'),
              tiles('Translate: "The shirt is too expensive."', 'Das Hemd ist zu teuer'),
              listen('Das kostet zehn Euro'),
              speak('Ich nehme das blaue Hemd'),
            ],
          },
        ],
      },
    ],
  },
  {
    language: 'French',
    units: [
      {
        title: 'Premiers pas',
        level: 'A1',
        lessons: [
          {
            title: 'Salutations',
            exercises: [
              mcq('What does "Merci beaucoup" mean?', ['Thank you very much', "You're welcome", 'Excuse me', 'Goodbye'], 'Thank you very much'),
              fill('Je ___ étudiant. (I am a student.)', 'suis'),
              tiles('Translate: "My name is Paul."', "Je m'appelle Paul"),
              listen('Bonne nuit'),
              speak('Enchanté'),
            ],
          },
          {
            title: 'Au café',
            exercises: [
              mcq('How do you say "A coffee, please"?', ["Un café, s'il vous plaît", 'Une baguette, merci', 'Au revoir', 'Bonjour madame'], "Un café, s'il vous plaît"),
              fill('Je voudrais ___ croissant. (I would like a croissant.)', 'un'),
              tiles('Translate: "The bill, please."', "L'addition s'il vous plaît"),
              listen('Je voudrais un thé'),
              speak('Bonjour, comment ça va?'),
            ],
          },
        ],
      },
    ],
  },
  {
    language: 'Japanese',
    units: [
      {
        title: 'はじめの一歩 (First steps)',
        level: 'A1',
        lessons: [
          {
            title: 'あいさつ (Greetings)',
            exercises: [
              mcq('What does "ありがとう" mean?', ['Thank you', 'Hello', 'Goodbye', 'Sorry'], 'Thank you'),
              mcq('Which one means "Good morning"?', ['おはよう', 'こんばんは', 'さようなら', 'すみません'], 'おはよう'),
              tiles('Translate: "I am a student."', 'わたし は がくせい です'),
              tiles('Translate: "My name is Tanaka."', 'わたし の なまえ は たなか です'),
              speak('こんにちは'),
            ],
          },
          {
            title: 'かず (Numbers)',
            exercises: [
              mcq('What does "さん" mean?', ['three', 'one', 'two', 'ten'], 'three'),
              mcq('Which one means "ten"?', ['じゅう', 'に', 'ご', 'なな'], 'じゅう'),
              tiles('Translate: "This is my book."', 'これ は わたし の ほん です'),
              tiles('Translate: "There are three cats."', 'ねこ が さんびき います'),
              speak('ありがとうございます'),
            ],
          },
        ],
      },
    ],
  },
];

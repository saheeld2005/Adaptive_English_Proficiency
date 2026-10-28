// Unit tests for learning.js. Run with: npm test
// Uses Node's built-in test runner, so no extra packages are needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAnswer,
  similarity,
  isCorrect,
  toClientExercise,
  nextReview,
  calculateStreak,
  lessonXp,
  testXp,
  newAchievements,
  listAchievements,
  MASTERED_BOX,
} from '../learning.js';

test('normalizeAnswer ignores case, accents, punctuation and extra spaces', () => {
  assert.equal(normalizeAnswer('  ¿Cómo   ESTÁS? '), 'como estas');
  assert.equal(normalizeAnswer("L'addition, s'il vous plaît."), 'laddition sil vous plait');
  assert.equal(normalizeAnswer(undefined), '');
});

test('similarity is 1 for equal answers and lower for different ones', () => {
  assert.equal(similarity('Hola', 'hola!'), 1);
  assert.equal(similarity('cat', ''), 0);
  // one letter different out of 13
  assert.ok(similarity('good morning', 'good mornin') > 0.9);
  assert.ok(similarity('good morning', 'see you later') < 0.5);
});

test('isCorrect needs an exact match for typed and tile exercises', () => {
  const fill = { type: 'fill_blank', answer: 'soy' };
  assert.equal(isCorrect(fill, 'Soy'), true);
  assert.equal(isCorrect(fill, 'estoy'), false);
  assert.equal(isCorrect(fill, undefined), false);

  const tiles = { type: 'word_order', answer: 'Me llamo Ana' };
  assert.equal(isCorrect(tiles, 'me llamo ana'), true);
  assert.equal(isCorrect(tiles, 'Ana llamo me'), false);
});

test('isCorrect forgives small slips in listening and speaking', () => {
  const speak = { type: 'speak', answer: 'Ich heiße Max' };
  assert.equal(isCorrect(speak, 'ich heisse max'), true);   // speech engine spelling
  assert.equal(isCorrect(speak, 'guten morgen'), false);

  const listen = { type: 'listen_type', answer: 'Hola, ¿cómo estás?' };
  assert.equal(isCorrect(listen, 'hola como esta'), true);  // one letter missing
});

test('toClientExercise never sends the answer', () => {
  const question = { id: 1, type: 'word_order', prompt: 'Translate', answer: 'Tengo dos hermanas', options: [] };
  const exercise = toClientExercise(question);
  assert.equal(exercise.answer, undefined);
  // the tiles are the words of the sentence, in some order
  assert.deepEqual([...exercise.options].sort(), ['Tengo', 'dos', 'hermanas'].sort());

  const mcq = toClientExercise({ id: 2, type: 'mcq', answer: 'b', options: ['a', 'b'] });
  assert.equal(mcq.answer, undefined);
  assert.deepEqual(mcq.options, ['a', 'b']);
  assert.equal(mcq.speakText, undefined);

  // a listening question from a test carries the text the browser reads aloud
  const listening = toClientExercise({ id: 3, type: 'mcq', answer: '09:50', options: ['09:15', '09:50'], speak_text: 'The train leaves at nine fifty.' });
  assert.equal(listening.speakText, 'The train leaves at nine fifty.');
  assert.equal(listening.answer, undefined);
});

test('nextReview moves items through the Leitner boxes', () => {
  assert.deepEqual(nextReview(1, true), { box: 2, daysUntilDue: 1 });
  assert.deepEqual(nextReview(2, true), { box: 3, daysUntilDue: 3 });
  assert.deepEqual(nextReview(4, true), { box: 5, daysUntilDue: 14 });
  assert.equal(nextReview(5, true).box, MASTERED_BOX);
  // a wrong answer always sends it back to the start, due today
  assert.deepEqual(nextReview(4, false), { box: 1, daysUntilDue: 0 });
});

test('calculateStreak counts consecutive days', () => {
  assert.equal(calculateStreak([]), 0);
  assert.equal(calculateStreak([0, 1, 2, 5]), 3);
  assert.equal(calculateStreak([1, 2]), 2);   // not practised yet today: still alive
  assert.equal(calculateStreak([2, 3]), 0);   // missed yesterday: broken
});

test('XP rules', () => {
  assert.equal(lessonXp(10, 80), 10);
  assert.equal(lessonXp(10, 100), 15);        // perfect lesson bonus
  assert.equal(testXp(70), 17);
});

test('achievements unlock from stats', () => {
  const before = { lessonsCompleted: 0, perfectLessons: 0, streak: 0, totalXp: 90, mastered: 0, languages: 0, testsPassed: 0 };
  const after = { ...before, lessonsCompleted: 1, totalXp: 105 };

  const unlocked = newAchievements(before, after).map((a) => a.id);
  assert.deepEqual(unlocked.sort(), ['first-lesson', 'xp-100']);

  const list = listAchievements(after);
  assert.equal(list.find((a) => a.id === 'first-lesson').unlocked, true);
  assert.equal(list.find((a) => a.id === 'streak-7').unlocked, false);
});

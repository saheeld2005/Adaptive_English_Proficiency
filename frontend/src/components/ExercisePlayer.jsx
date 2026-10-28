// Plays a list of exercises one at a time, like a Duolingo lesson:
// answer -> Check -> green/red feedback -> Continue.
// Used by both the Lesson page and the Review page.
import { useEffect, useState } from 'react';
import { Award, Check, Flame, Mic, PartyPopper, Target, Turtle, Volume2, X, Zap } from 'lucide-react';
import { api } from '../api';
import { canListen, canSpeak, listen, speak } from '../speech';

const INSTRUCTIONS = {
  mcq: 'Choose the right answer',
  fill_blank: 'Fill in the blank',
  word_order: 'Build the sentence',
  listen_type: 'Type what you hear',
  speak: 'Speak this sentence',
};

// Exercises that need speech support can be skipped if the browser lacks it.
const SKIPPABLE = { speak: "Can't speak now", listen_type: "Can't listen now" };

const TILE = 'rounded-xl border-2 border-b-4 px-4 py-2 font-medium transition-colors';

export default function ExercisePlayer({ exercises, language, onFinish }) {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [answers, setAnswers] = useState({});
  const [skipped, setSkipped] = useState([]);
  const [feedback, setFeedback] = useState(null); // { correct, correctAnswer }
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  const exercise = exercises[index];
  const isLast = index === exercises.length - 1;
  const exerciseLanguage = exercise.language || language;

  async function check() {
    if (!answer.trim() || checking) return;
    setChecking(true);
    setError('');
    try {
      setFeedback(await api.post(`/learn/exercises/${exercise.id}/check`, { answer }));
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  }

  function moveOn(newAnswers, newSkipped) {
    if (isLast) {
      onFinish({ answers: newAnswers, skipped: newSkipped });
      return;
    }
    setAnswers(newAnswers);
    setSkipped(newSkipped);
    setIndex(index + 1);
    setAnswer('');
    setFeedback(null);
  }

  // Enter works everywhere: first press checks, second press continues.
  function handleSubmit(event) {
    event.preventDefault();
    if (feedback) {
      moveOn({ ...answers, [exercise.id]: answer }, skipped);
    } else {
      check();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl">
      <div
        className="h-3 rounded-full bg-slate-200 dark:bg-slate-700"
        role="progressbar"
        aria-valuenow={index}
        aria-valuemax={exercises.length}
      >
        <div
          className="h-full rounded-full bg-green-500 transition-all"
          style={{ width: `${(index / exercises.length) * 100}%` }}
        />
      </div>

      <div className="card mt-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent-600">
          {INSTRUCTIONS[exercise.type]}
        </p>
        <h2 className="mt-2 text-xl font-semibold">{exercise.prompt}</h2>

        <div className="mt-6">
          {/* key resets the input's own state for every new exercise */}
          <ExerciseInput
            key={exercise.id}
            exercise={exercise}
            language={exerciseLanguage}
            answer={answer}
            setAnswer={setAnswer}
            disabled={Boolean(feedback)}
          />
        </div>

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </div>

      {feedback ? (
        <div
          role="status"
          className={`mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl p-5 ${
            feedback.correct
              ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200'
              : 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'
          }`}
        >
          <div>
            <p className="flex items-center gap-2 text-lg font-bold">
              {feedback.correct ? <Check className="h-6 w-6" /> : <X className="h-6 w-6" />}
              {feedback.correct ? 'Correct!' : 'Not quite'}
            </p>
            {!feedback.correct && (
              <p className="mt-1 text-sm">
                Correct answer: <strong>{feedback.correctAnswer}</strong>
              </p>
            )}
          </div>
          <button
            type="submit"
            autoFocus
            className={`btn px-8 py-3 text-white ${
              feedback.correct ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {isLast ? 'Finish' : 'Continue'}
          </button>
        </div>
      ) : (
        <div className="mt-6 flex items-center justify-between gap-3">
          {SKIPPABLE[exercise.type] ? (
            <button type="button" className="btn-secondary" onClick={() => moveOn(answers, [...skipped, exercise.id])}>
              {SKIPPABLE[exercise.type]}
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="btn-primary px-8 py-3" disabled={!answer.trim() || checking}>
            {checking ? 'Checking...' : 'Check'}
          </button>
        </div>
      )}
    </form>
  );
}

function ExerciseInput({ exercise, language, answer, setAnswer, disabled }) {
  if (exercise.type === 'mcq') {
    return (
      <div>
        {exercise.audio_url && (
          <audio controls src={exercise.audio_url} className="mb-4 w-full">
            Your browser cannot play this audio.
          </audio>
        )}
        {/* a listening question from a test, being reviewed */}
        {exercise.speakText && <ListenButtons text={exercise.speakText} language={language} />}
        <div className="grid gap-3 sm:grid-cols-2">
          {exercise.options.map((option) => (
            <button
              type="button"
              key={option}
              disabled={disabled}
              onClick={() => setAnswer(option)}
              className={`${TILE} text-left ${
                answer === option
                  ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-100'
                  : 'border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (exercise.type === 'word_order') {
    return <WordTiles tiles={exercise.options} setAnswer={setAnswer} disabled={disabled} />;
  }

  if (exercise.type === 'speak') {
    return (
      <SpeakInput exercise={exercise} language={language} answer={answer} setAnswer={setAnswer} disabled={disabled} />
    );
  }

  // fill_blank and listen_type are both typed answers
  return (
    <div>
      {exercise.type === 'listen_type' && <ListenButtons text={exercise.speakText} language={language} />}
      <input
        className="input text-lg"
        autoFocus={exercise.type === 'fill_blank'}
        placeholder={exercise.type === 'listen_type' ? 'Type what you hear' : 'Type the missing word'}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        disabled={disabled}
        autoComplete="off"
        spellCheck="false"
        aria-label="Your answer"
      />
    </div>
  );
}

function ListenButtons({ text, language }) {
  // Duolingo plays the sentence as soon as the exercise appears.
  useEffect(() => {
    speak(text, language);
  }, [text, language]);

  if (!canSpeak()) {
    return (
      <p className="mb-4 text-sm text-slate-500">
        Your browser cannot play speech. Use &ldquo;Can&apos;t listen now&rdquo; to skip.
      </p>
    );
  }

  return (
    <div className="mb-5 flex gap-3">
      <button
        type="button"
        onClick={() => speak(text, language)}
        className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-white hover:bg-brand-700"
        aria-label="Play the sentence"
      >
        <Volume2 className="h-8 w-8" />
      </button>
      <button
        type="button"
        onClick={() => speak(text, language, 0.5)}
        className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-100 text-brand-700 hover:bg-brand-50"
        aria-label="Play the sentence slowly"
      >
        <Turtle className="h-7 w-7" />
      </button>
    </div>
  );
}

// The learner taps words from the bank to build the sentence, and taps them again to remove.
function WordTiles({ tiles, setAnswer, disabled }) {
  const [chosen, setChosen] = useState([]); // positions in `tiles`, in the order tapped

  function update(next) {
    setChosen(next);
    setAnswer(next.map((i) => tiles[i]).join(' '));
  }

  return (
    <div>
      <div className="flex min-h-[3.75rem] flex-wrap gap-2 border-b-2 border-slate-200 pb-3 dark:border-slate-600">
        {chosen.map((tileIndex, position) => (
          <button
            type="button"
            key={tileIndex}
            disabled={disabled}
            onClick={() => update(chosen.filter((_, p) => p !== position))}
            className={`${TILE} border-slate-300 bg-white dark:border-slate-500 dark:bg-slate-800`}
          >
            {tiles[tileIndex]}
          </button>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {tiles.map((word, i) => {
          const used = chosen.includes(i);
          return (
            <button
              type="button"
              key={i}
              disabled={disabled || used}
              onClick={() => update([...chosen, i])}
              aria-hidden={used}
              className={`${TILE} ${
                used
                  ? 'border-slate-200 bg-slate-100 text-transparent dark:border-slate-700 dark:bg-slate-700'
                  : 'border-slate-300 bg-white hover:bg-slate-50 dark:border-slate-500 dark:bg-slate-800 dark:hover:bg-slate-700'
              }`}
            >
              {word}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SpeakInput({ exercise, language, answer, setAnswer, disabled }) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  async function record() {
    setError('');
    setListening(true);
    try {
      const heard = await listen(language);
      setAnswer(heard);
      if (!heard) setError("We didn't catch that. Try again.");
    } catch (err) {
      setError(
        err.message === 'not-allowed'
          ? 'Microphone access is blocked. Allow it from the icon in the address bar.'
          : "We didn't catch that. Try again."
      );
    } finally {
      setListening(false);
    }
  }

  return (
    <div className="text-center">
      <p className="text-2xl font-semibold">{exercise.speakText}</p>
      {canSpeak() && (
        <button type="button" onClick={() => speak(exercise.speakText, language)} className="btn-secondary mt-3">
          <Volume2 className="h-4 w-4" /> Hear it first
        </button>
      )}

      {canListen() ? (
        <button
          type="button"
          onClick={record}
          disabled={disabled || listening}
          aria-label="Start speaking"
          className={`mx-auto mt-6 flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg ${
            listening ? 'animate-pulse bg-red-500' : 'bg-brand-600 hover:bg-brand-700'
          }`}
        >
          <Mic className="h-8 w-8" />
        </button>
      ) : (
        <p className="mt-6 text-sm text-slate-500">
          Speech recognition needs Chrome or Edge. Use &ldquo;Can&apos;t speak now&rdquo; to skip.
        </p>
      )}

      {listening && <p className="mt-3 text-sm text-slate-500">Listening...</p>}
      {answer && !listening && (
        <p className="mt-4">
          You said: <strong>{answer}</strong>
        </p>
      )}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}

// The "Lesson complete!" screen shown after a lesson or a review session.
export function SessionSummary({ title, result, children }) {
  const stats = [
    { icon: Zap, label: 'XP earned', value: `+${result.xpEarned}`, color: 'text-amber-500' },
    { icon: Target, label: 'Accuracy', value: `${result.accuracy}%`, color: 'text-green-600' },
    { icon: Flame, label: 'Day streak', value: result.streak, color: 'text-orange-500' },
  ];

  return (
    <div className="mx-auto max-w-lg text-center">
      <PartyPopper className="mx-auto h-16 w-16 text-accent-500" />
      <h1 className="mt-4 text-3xl font-bold">{title}</h1>
      <p className="mt-2 text-slate-500">
        {result.correct} of {result.total} correct
        {result.mastered ? ` · ${result.mastered} mastered` : ''}
      </p>

      <div className="mt-8 grid grid-cols-3 gap-3">
        {stats.map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="card p-4">
            <Icon className={`mx-auto h-7 w-7 ${color}`} />
            <p className="mt-2 text-2xl font-bold">{value}</p>
            <p className="text-xs text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      {result.newAchievements.length > 0 && (
        <div className="card mt-6 text-left">
          <p className="font-semibold">Achievement unlocked!</p>
          <ul className="mt-3 space-y-2">
            {result.newAchievements.map((a) => (
              <li key={a.id} className="flex items-center gap-3">
                <Award className="h-6 w-6 text-amber-500" />
                <span>
                  <strong>{a.title}</strong>
                  <span className="text-sm text-slate-500"> — {a.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  );
}

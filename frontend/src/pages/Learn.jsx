// The learning path: pick a language, then work through its units lesson by lesson.
// Lessons unlock in order (the server decides which ones are open).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Lock, Star } from 'lucide-react';
import { api } from '../api';
import TodayStats from '../components/TodayStats';

// Shifts each lesson left/right so the path zig-zags, like Duolingo's.
const NODE_OFFSETS = ['ml-0', 'ml-12', 'ml-24', 'ml-12'];

const UNIT_COLOURS = ['bg-brand-600', 'bg-accent-600'];

const NODE_STYLES = {
  completed: 'bg-green-500 text-white',
  unlocked: 'bg-brand-600 text-white ring-8 ring-brand-100 dark:ring-brand-900',
  locked: 'bg-slate-200 text-slate-400 dark:bg-slate-700 dark:text-slate-500',
};

export default function Learn() {
  const [language, setLanguage] = useState(localStorage.getItem('learn-language') || '');
  const [path, setPath] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const query = language ? `?language=${encodeURIComponent(language)}` : '';
    api.get(`/learn/path${query}`).then(setPath).catch((err) => setError(err.message));
  }, [language]);

  useEffect(() => {
    api.get('/progress').then(setProgress).catch(() => setProgress(null));
  }, []);

  function chooseLanguage(next) {
    localStorage.setItem('learn-language', next);
    setLanguage(next);
  }

  if (error) return <p className="text-red-600">{error}</p>;
  if (!path) return <p className="text-slate-500">Loading your path...</p>;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div>
        <h1 className="text-2xl font-bold">Learn</h1>
        <p className="text-sm text-slate-500">Short lessons, a few minutes each. Finish one to unlock the next.</p>

        <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Language">
          {path.languages.map((item) => (
            <button
              key={item}
              role="tab"
              aria-selected={item === path.language}
              onClick={() => chooseLanguage(item)}
              className={item === path.language ? 'btn-primary' : 'btn-secondary'}
            >
              {item}
            </button>
          ))}
        </div>

        {path.units.length === 0 && <p className="mt-8 text-slate-500">No lessons for this language yet.</p>}

        {path.units.map((unit, unitIndex) => (
          <section key={unit.id} className="mt-8">
            <div className={`rounded-2xl p-5 text-white ${UNIT_COLOURS[unitIndex % UNIT_COLOURS.length]}`}>
              <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
                Unit {unitIndex + 1} · {unit.level}
              </p>
              <h2 className="mt-1 text-xl font-bold">{unit.title}</h2>
            </div>

            <div className="mt-6 space-y-6 pl-4">
              {unit.lessons.map((lesson, i) => (
                <LessonNode key={lesson.id} lesson={lesson} offset={NODE_OFFSETS[i % NODE_OFFSETS.length]} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <aside>{progress && <TodayStats progress={progress} vertical />}</aside>
    </div>
  );
}

function LessonNode({ lesson, offset }) {
  const Icon = lesson.status === 'completed' ? Check : lesson.status === 'locked' ? Lock : Star;

  let detail = `${lesson.exerciseCount} exercises · +${lesson.xpReward} XP`;
  if (lesson.status === 'completed') detail = `Best score ${lesson.bestAccuracy}% · practise again`;
  if (lesson.status === 'locked') detail = 'Finish the lesson before this one';

  const content = (
    <>
      <span
        className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full shadow-md ${NODE_STYLES[lesson.status]}`}
      >
        <Icon className="h-7 w-7" />
      </span>
      <span>
        <span className="block font-semibold">{lesson.title}</span>
        <span className="block text-xs text-slate-500">{detail}</span>
      </span>
    </>
  );

  if (lesson.status === 'locked') {
    return (
      <div className={`flex w-fit items-center gap-4 ${offset}`} aria-disabled="true">
        {content}
      </div>
    );
  }

  return (
    <Link
      to={`/lessons/${lesson.id}`}
      className={`flex w-fit items-center gap-4 rounded-full pr-4 transition-transform hover:scale-105 ${offset}`}
    >
      {content}
    </Link>
  );
}

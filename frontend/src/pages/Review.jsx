// Smart Review: practise the questions you got wrong, when they are due.
// Each correct answer pushes an item further into the future (spaced repetition).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck } from 'lucide-react';
import { api } from '../api';
import ExercisePlayer, { SessionSummary } from '../components/ExercisePlayer';

export default function Review() {
  const [exercises, setExercises] = useState(null);
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/learn/review')
      .then((data) => setExercises(data.exercises))
      .catch((err) => setError(err.message));
  }, []);

  async function finish(session) {
    setSaving(true);
    try {
      setResult(await api.post('/learn/review/complete', session));
      window.dispatchEvent(new Event('progress-changed')); // updates the streak / XP chip
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (error) return <p className="text-red-600">{error}</p>;
  if (!exercises) return <p className="text-slate-500">Loading your review...</p>;
  if (saving) return <p className="text-slate-500">Saving your progress...</p>;

  if (result) {
    return (
      <SessionSummary title="Review complete!" result={result}>
        <Link to="/learn" className="btn-primary px-8 py-3">Back to learning</Link>
      </SessionSummary>
    );
  }

  if (exercises.length === 0) {
    return (
      <div className="card mx-auto max-w-md text-center">
        <CalendarCheck className="mx-auto h-12 w-12 text-green-500" />
        <h1 className="mt-4 text-2xl font-bold">All caught up</h1>
        <p className="mt-2 text-slate-500">
          Nothing is due for review. Mistakes from lessons and tests will show up here when it&apos;s time to
          practise them again.
        </p>
        <Link to="/learn" className="btn-primary mt-6">Continue learning</Link>
      </div>
    );
  }

  return (
    <div>
      <div className="mx-auto mb-4 max-w-2xl">
        <h1 className="text-2xl font-bold">Practice</h1>
        <p className="text-sm text-slate-500">
          {exercises.length} item{exercises.length === 1 ? '' : 's'} due. Get them right to space them further apart.
        </p>
      </div>
      <ExercisePlayer exercises={exercises} onFinish={finish} />
    </div>
  );
}

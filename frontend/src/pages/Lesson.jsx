// One lesson: play its exercises, then send the answers to be graded and show the result.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Lock, X } from 'lucide-react';
import { api } from '../api';
import ExercisePlayer, { SessionSummary } from '../components/ExercisePlayer';

export default function Lesson() {
  const { id } = useParams();
  const [lesson, setLesson] = useState(null);
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/learn/lessons/${id}`).then(setLesson).catch((err) => setError(err.message));
  }, [id]);

  async function finish(session) {
    setSaving(true);
    try {
      setResult(await api.post(`/learn/lessons/${id}/complete`, session));
      window.dispatchEvent(new Event('progress-changed')); // updates the streak / XP chip
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return (
      <div className="card mx-auto max-w-md text-center">
        <Lock className="mx-auto h-10 w-10 text-slate-400" />
        <p className="mt-4 font-medium">{error}</p>
        <Link to="/learn" className="btn-primary mt-6">Back to the path</Link>
      </div>
    );
  }
  if (!lesson) return <p className="text-slate-500">Loading lesson...</p>;
  if (saving) return <p className="text-slate-500">Saving your progress...</p>;

  if (result) {
    return (
      <SessionSummary title="Lesson complete!" result={result}>
        <Link to="/learn" className="btn-primary px-8 py-3">Continue</Link>
        {result.mistakes > 0 && (
          <Link to="/review" className="btn-secondary px-6 py-3">Practise your mistakes</Link>
        )}
      </SessionSummary>
    );
  }

  if (lesson.exercises.length === 0) {
    return <p className="text-slate-500">This lesson has no exercises yet.</p>;
  }

  return (
    <div>
      <div className="mx-auto mb-4 flex max-w-2xl items-center justify-between">
        <Link to="/learn" className="text-slate-400 hover:text-slate-600" aria-label="Quit lesson">
          <X className="h-6 w-6" />
        </Link>
        <p className="text-sm text-slate-500">
          {lesson.language} · {lesson.unitTitle} · {lesson.title}
        </p>
      </div>
      <ExercisePlayer exercises={lesson.exercises} language={lesson.language} onFinish={finish} />
    </div>
  );
}

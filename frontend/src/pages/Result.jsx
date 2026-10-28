// Result page for one attempt: score, CEFR level, per-skill breakdown and writing feedback.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { BarList } from '../components/Charts';

export default function Result() {
  const { id } = useParams();
  const [attempt, setAttempt] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/attempts/${id}`).then(setAttempt).catch((err) => setError(err.message));
  }, [id]);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!attempt) return <p className="text-slate-500">Loading your result...</p>;

  const passed = attempt.status === 'passed';
  const skills = Object.entries(attempt.section_scores || {}).map(([skill, score]) => ({
    skill,
    score,
  }));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="card text-center">
        <p className="text-sm text-slate-500">{attempt.title}</p>

        <p className={`mt-4 text-6xl font-bold ${passed ? 'text-green-600' : 'text-red-600'}`}>
          {attempt.score}%
        </p>

        <p className="mt-2 text-lg font-semibold">
          Estimated CEFR level: <span className="text-brand-600">{attempt.cefr_level}</span>
        </p>

        <span
          className={`mt-4 inline-block rounded-full px-4 py-1 text-sm font-semibold ${
            passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
          }`}
        >
          {passed ? 'Passed' : 'Not passed'}
        </span>

        <p className="mt-4 text-sm text-slate-500">
          Completed on {new Date(attempt.completed_at).toLocaleString()}
        </p>
      </div>

      <div className="card">
        <h2 className="mb-4 font-semibold">Score by section</h2>
        <BarList items={skills} />
      </div>

      {attempt.writing_answer && (
        <div className="card">
          <h2 className="font-semibold">Writing feedback</h2>
          <p className="mt-2 rounded-lg bg-accent-100 p-4 text-sm text-slate-700">
            {attempt.writing_feedback}
          </p>
          <h3 className="mt-5 text-sm font-semibold text-slate-500">Your answer</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-400">
            {attempt.writing_answer}
          </p>
        </div>
      )}

      <div className="flex gap-3">
        <Link to="/dashboard" className="btn-secondary">Back to dashboard</Link>
        <Link to="/tests" className="btn-primary">Take another test</Link>
      </div>
    </div>
  );
}

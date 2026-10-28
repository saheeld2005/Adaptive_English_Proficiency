// Two leaderboards: this week's XP league (resets every Monday) and best test scores.
import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { api } from '../api';

const TABS = [
  { id: 'weekly', label: 'Weekly league', column: 'XP this week' },
  { id: 'scores', label: 'Best test scores', column: 'Best score' },
];

export default function Leaderboard() {
  const [tab, setTab] = useState('weekly');
  const [weekly, setWeekly] = useState([]);
  const [scores, setScores] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/leaderboard/weekly').then(setWeekly).catch((err) => setError(err.message));
    api.get('/leaderboard').then(setScores).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;

  const entries = tab === 'weekly' ? weekly : scores;
  const current = TABS.find((t) => t.id === tab);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Leaderboard</h1>
        <p className="text-sm text-slate-500">
          {tab === 'weekly'
            ? 'XP earned since Monday from lessons, practice and tests. Resets every week.'
            : "Ranked by each learner's best proficiency test score."}
        </p>
      </div>

      <div className="flex gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={tab === t.id ? 'btn-primary' : 'btn-secondary'}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="card">
        {entries.length === 0 ? (
          <p className="text-sm text-slate-500">
            {tab === 'weekly' ? 'Nobody has earned XP this week yet.' : 'Nobody has finished a test yet.'}
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700">
              <tr>
                <th className="py-2">Rank</th>
                <th className="py-2">Learner</th>
                <th className="py-2">{current.column}</th>
                {tab === 'scores' && <th className="py-2">Tests taken</th>}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                // keyed by rank: two learners can share a name
                <tr key={`${tab}-${index}`} className="border-b border-slate-100 dark:border-slate-700">
                  <td className="py-3">
                    {index < 3 ? (
                      <Trophy className="h-4 w-4 text-accent-500" />
                    ) : (
                      <span className="text-slate-500">#{index + 1}</span>
                    )}
                  </td>
                  <td className="py-3 font-medium">{entry.name}</td>
                  <td className="py-3">{tab === 'weekly' ? `${entry.xp} XP` : `${entry.score}%`}</td>
                  {tab === 'scores' && <td className="py-3 text-slate-500">{entry.tests_completed}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

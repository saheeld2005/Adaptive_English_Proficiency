// Profile details, daily goal, achievements and the full test history.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Lock } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../AuthContext';

// Same four levels Duolingo offers.
const GOALS = [
  { value: 10, label: 'Casual' },
  { value: 20, label: 'Regular' },
  { value: 30, label: 'Serious' },
  { value: 50, label: 'Intense' },
];

export default function Profile() {
  const { user } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    api.get('/attempts').then(setAttempts).catch(() => setAttempts([]));
    api.get('/progress').then(setProgress).catch(() => setProgress(null));
  }, []);

  async function changeGoal(dailyGoal) {
    setProgress(await api.put('/progress/goal', { dailyGoal }));
  }

  const unlockedCount = progress ? progress.achievements.filter((a) => a.unlocked).length : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

      <div className="card">
        <h2 className="font-semibold">Account details</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-slate-500">Name</dt>
            <dd className="font-medium">{user.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500">Email</dt>
            <dd className="font-medium">{user.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500">Role</dt>
            <dd className="font-medium capitalize">{user.role}</dd>
          </div>
        </dl>
      </div>

      {progress && (
        <>
          <div className="card">
            <h2 className="font-semibold">Daily goal</h2>
            <p className="mt-1 text-sm text-slate-500">How much XP do you want to earn each day?</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              {GOALS.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => changeGoal(value)}
                  aria-pressed={progress.dailyGoal === value}
                  className={`rounded-xl border-2 p-4 text-left transition-colors ${
                    progress.dailyGoal === value
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/40'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-sm text-slate-500">{value} XP / day</span>
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <h2 className="font-semibold">
              Achievements{' '}
              <span className="text-sm font-normal text-slate-500">
                ({unlockedCount} of {progress.achievements.length})
              </span>
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {progress.achievements.map((a) => (
                <div
                  key={a.id}
                  className={`flex items-center gap-3 rounded-xl border p-3 ${
                    a.unlocked
                      ? 'border-amber-200 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/20'
                      : 'border-slate-200 opacity-60 dark:border-slate-700'
                  }`}
                >
                  {a.unlocked ? (
                    <Award className="h-8 w-8 shrink-0 text-amber-500" />
                  ) : (
                    <Lock className="h-8 w-8 shrink-0 text-slate-400" />
                  )}
                  <div>
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-xs text-slate-500">{a.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="card">
        <h2 className="mb-4 font-semibold">Test history</h2>

        {attempts.length === 0 ? (
          <p className="text-sm text-slate-500">No tests completed yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700">
                <tr>
                  <th className="py-2">Test</th>
                  <th className="py-2">Language</th>
                  <th className="py-2">Score</th>
                  <th className="py-2">Level</th>
                  <th className="py-2">Date</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => (
                  <tr key={attempt.id} className="border-b border-slate-100 dark:border-slate-700">
                    <td className="py-3 font-medium">{attempt.title}</td>
                    <td className="py-3">{attempt.language}</td>
                    <td className="py-3">{attempt.score}%</td>
                    <td className="py-3">{attempt.cefr_level}</td>
                    <td className="py-3 text-slate-500">
                      {new Date(attempt.completed_at).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <Link to={`/results/${attempt.id}`} className="text-brand-600">View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// Learner dashboard: summary cards, score trend, skill breakdown and history.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { BarList, LineChart } from '../components/Charts';
import TodayStats from '../components/TodayStats';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard').then(setData).catch((err) => setError(err.message));
    api.get('/progress').then(setProgress).catch(() => setProgress(null));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <p className="text-slate-500">Loading your dashboard...</p>;

  const cards = [
    { label: 'Current level', value: data.currentLevel },
    { label: 'Tests completed', value: data.testsCompleted },
    { label: 'Average score', value: `${data.averageScore}%` },
    { label: 'Tests passed', value: data.passed },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Hi {user.name.split(' ')[0]}</h1>
          <p className="text-sm text-slate-500">Here is how your assessments are going.</p>
        </div>
        <div className="flex gap-3">
          <Link to="/learn" className="btn-primary">Continue learning</Link>
          <Link to="/tests" className="btn-secondary">Take a test</Link>
        </div>
      </div>

      {progress && <TodayStats progress={progress} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value }) => (
          <div key={label} className="card">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-bold text-brand-600 dark:text-blue-300">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-4 font-semibold">Score trend</h2>
          <LineChart points={data.scoreTrend} />
        </div>
        <div className="card">
          <h2 className="mb-4 font-semibold">Skill breakdown</h2>
          <BarList items={data.skillScores} />
        </div>
      </div>

      <div className="card">
        <h2 className="mb-4 font-semibold">Recent attempts</h2>

        {data.recentAttempts.length === 0 ? (
          <p className="text-sm text-slate-500">
            You have not taken a test yet. <Link to="/tests" className="text-brand-600">Start one now.</Link>
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700">
                <tr>
                  <th className="py-2">Test</th>
                  <th className="py-2">Score</th>
                  <th className="py-2">Level</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Date</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {data.recentAttempts.map((attempt) => (
                  <tr key={attempt.id} className="border-b border-slate-100 dark:border-slate-700">
                    <td className="py-3 font-medium">{attempt.title}</td>
                    <td className="py-3">{attempt.score}%</td>
                    <td className="py-3">{attempt.cefr_level}</td>
                    <td className={`py-3 font-medium ${attempt.status === 'passed' ? 'text-green-600' : 'text-red-600'}`}>
                      {attempt.status}
                    </td>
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

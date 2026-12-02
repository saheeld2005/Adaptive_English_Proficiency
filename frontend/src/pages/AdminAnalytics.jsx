// Admin analytics: activity over the last 4 weeks, score trend, results per language,
// CEFR levels, skill averages and the questions learners get wrong most often.
import { useEffect, useState } from 'react';
import { api } from '../api';
import { BarList, ColumnChart, LineChart } from '../components/Charts';

export default function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/analytics').then(setData).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <p className="text-slate-500">Loading analytics...</p>;

  const cards = [
    { label: 'Active learners', value: data.thisWeek.activeLearners },
    { label: 'XP earned', value: data.thisWeek.xp },
    { label: 'Lessons completed', value: data.thisWeek.lessonsCompleted },
    { label: 'Tests taken', value: data.thisWeek.testsTaken },
  ];

  const mostAtOneLevel = Math.max(1, ...data.levels.map((l) => l.learners));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Analytics</h1>
        <p className="text-sm text-slate-500">How learners use LinguaPro and where they struggle.</p>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase text-slate-500">Last 7 days</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(({ label, value }) => (
            <div key={label} className="card">
              <p className="text-sm text-slate-500">{label}</p>
              <p className="mt-2 text-3xl font-bold text-brand-600 dark:text-blue-300">{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold">Daily active learners</h2>
        <p className="mb-4 text-sm text-slate-500">Learners who earned XP on each of the last 28 days</p>
        <ColumnChart
          items={data.dailyActivity.map((d) => ({ label: d.label, value: d.learners }))}
          labelEvery={7}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="font-semibold">Average test score per week</h2>
          <p className="mb-4 text-sm text-slate-500">Week starting</p>
          <LineChart points={data.weeklyScores} />
        </div>

        <div className="card">
          <h2 className="font-semibold">Average score per skill</h2>
          <p className="mb-4 text-sm text-slate-500">Across every test attempt, weakest first</p>
          <BarList items={data.skills} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="card lg:col-span-3">
          <h2 className="mb-4 font-semibold">Results per language</h2>
          {data.languages.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No tests taken yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700">
                  <tr>
                    <th className="py-2 pr-3">Language</th>
                    <th className="px-2 py-2 text-right">Learners</th>
                    <th className="px-2 py-2 text-right">Tests</th>
                    <th className="px-2 py-2 text-right">Avg score</th>
                    <th className="px-2 py-2 text-right">Pass rate</th>
                  </tr>
                </thead>
                <tbody>
                  {data.languages.map((row) => (
                    <tr key={row.language} className="border-b border-slate-100 dark:border-slate-700">
                      <td className="py-3 font-medium">{row.language}</td>
                      <td className="px-2 py-3 text-right">{row.learners}</td>
                      <td className="px-2 py-3 text-right">{row.attempts}</td>
                      <td className="px-2 py-3 text-right">{row.averageScore}%</td>
                      <td className="px-2 py-3 text-right">{row.passRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card lg:col-span-2">
          <h2 className="font-semibold">Learners by CEFR level</h2>
          <p className="mb-4 text-sm text-slate-500">Based on each learner's latest test</p>
          <div className="space-y-3">
            {data.levels.map(({ level, learners }) => (
              <div key={level} className="flex items-center gap-3 text-sm">
                <span className="w-8 font-semibold">{level}</span>
                <div className="h-3 flex-1 rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full rounded-full bg-accent-500"
                    style={{ width: `${(learners / mostAtOneLevel) * 100}%` }}
                  />
                </div>
                <span className="w-6 text-right text-slate-500">{learners}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold">Most-missed questions</h2>
        <p className="mb-4 text-sm text-slate-500">
          Questions the most learners answered wrong (they are in their review queue)
        </p>
        {data.mostMissed.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No mistakes recorded yet.</p>
        ) : (
          <ol className="space-y-3">
            {data.mostMissed.map((q) => (
              <li key={q.id} className="flex items-start justify-between gap-4 text-sm">
                <div>
                  {/* reading questions have a long passage, so show two lines at most */}
                  <p className="line-clamp-2 font-medium" title={q.prompt}>{q.prompt}</p>
                  <p className="text-xs text-slate-500">
                    {q.language} · {q.section}
                  </p>
                </div>
                <span className="whitespace-nowrap font-semibold text-red-600">
                  {q.learners} {q.learners === 1 ? 'learner' : 'learners'}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

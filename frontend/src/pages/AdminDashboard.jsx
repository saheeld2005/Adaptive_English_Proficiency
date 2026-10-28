// Admin overview: totals, pass/fail split and the list of registered users.
import { useEffect, useState } from 'react';
import { api } from '../api';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/stats').then(setStats).catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!stats) return <p className="text-slate-500">Loading statistics...</p>;

  const cards = [
    { label: 'Registered users', value: stats.totalUsers },
    { label: 'Questions', value: stats.totalQuestions },
    { label: 'Tests taken', value: stats.totalAttempts },
    { label: 'Passed', value: stats.passed },
  ];

  const passRate = stats.totalAttempts
    ? Math.round((stats.passed / stats.totalAttempts) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Admin dashboard</h1>
        <p className="text-sm text-slate-500">Platform statistics at a glance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value }) => (
          <div key={label} className="card">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-bold text-brand-600 dark:text-blue-300">{value}</p>
          </div>
        ))}
      </div>

      <div className="card">
        <h2 className="font-semibold">Pass rate</h2>
        <p className="mt-2 text-sm text-slate-500">
          {stats.passed} passed, {stats.failed} failed
        </p>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-red-200">
          <div className="h-full bg-green-500" style={{ width: `${passRate}%` }} />
        </div>
        <p className="mt-2 text-sm font-semibold">{passRate}% pass rate</p>
      </div>

      <div className="card">
        <h2 className="mb-4 font-semibold">Users</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[500px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700">
              <tr>
                <th className="py-2">Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">Role</th>
                <th className="py-2">Joined</th>
              </tr>
            </thead>
            <tbody>
              {stats.users.map((user) => (
                <tr key={user.id} className="border-b border-slate-100 dark:border-slate-700">
                  <td className="py-3 font-medium">{user.name}</td>
                  <td className="py-3 text-slate-500">{user.email}</td>
                  <td className="py-3 capitalize">{user.role}</td>
                  <td className="py-3 text-slate-500">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

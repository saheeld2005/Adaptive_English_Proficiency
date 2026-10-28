// Browse the available tests and filter them by language.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { api } from '../api';

export default function Tests() {
  const [tests, setTests] = useState([]);
  const [language, setLanguage] = useState('All');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/tests').then(setTests).catch((err) => setError(err.message));
  }, []);

  const languages = ['All', ...new Set(tests.map((test) => test.language))];
  const visibleTests = language === 'All' ? tests : tests.filter((t) => t.language === language);

  if (error) return <p className="text-red-600">{error}</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Available tests</h1>
          <p className="text-sm text-slate-500">Pick a language and level to get started.</p>
        </div>
        <select
          className="input w-auto"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
        >
          {languages.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visibleTests.map((test) => (
          <div key={test.id} className="card flex flex-col">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-700">
                {test.language}
              </span>
              <span className="rounded-full bg-accent-100 px-2.5 py-1 text-xs font-semibold text-accent-600">
                {test.level}
              </span>
            </div>

            <h2 className="mt-4 text-lg font-semibold">{test.title}</h2>
            <p className="mt-2 flex-1 text-sm text-slate-600 dark:text-slate-400">{test.description}</p>

            <div className="mt-5 flex items-center justify-between">
              <span className="flex items-center gap-1 text-sm text-slate-500">
                <Clock className="h-4 w-4" />
                {test.duration_minutes} min
              </span>
              <Link to={`/tests/${test.id}`} className="btn-primary">Start test</Link>
            </div>
          </div>
        ))}
      </div>

      {visibleTests.length === 0 && (
        <p className="text-sm text-slate-500">No tests found for that language.</p>
      )}
    </div>
  );
}

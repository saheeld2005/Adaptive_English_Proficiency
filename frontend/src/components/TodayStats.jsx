// Streak, daily goal, total XP and reviews due. Shown on the Dashboard (as a row)
// and on the Learn page (as a column).
import { Link } from 'react-router-dom';
import { Dumbbell, Flame, Zap } from 'lucide-react';

export default function TodayStats({ progress, vertical = false }) {
  const goalPercent = Math.min(100, Math.round((progress.todayXp / progress.dailyGoal) * 100));

  return (
    <div className={vertical ? 'space-y-4' : 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4'}>
      <div className="card flex items-center gap-4">
        <Flame className={`h-10 w-10 ${progress.streak ? 'text-orange-500' : 'text-slate-300'}`} />
        <div>
          <p className="text-2xl font-bold">{progress.streak}</p>
          <p className="text-sm text-slate-500">day streak</p>
        </div>
      </div>

      <div className="card">
        <div className="flex justify-between text-sm">
          <span className="font-medium">Daily goal</span>
          <span className="text-slate-500">
            {progress.todayXp} / {progress.dailyGoal} XP
          </span>
        </div>
        <div className="mt-3 h-3 rounded-full bg-slate-200 dark:bg-slate-700">
          <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${goalPercent}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {goalPercent >= 100 ? 'Goal reached today!' : `${progress.dailyGoal - progress.todayXp} XP to go`}
        </p>
      </div>

      <div className="card flex items-center gap-4">
        <Zap className="h-10 w-10 text-amber-400" />
        <div>
          <p className="text-2xl font-bold">{progress.totalXp}</p>
          <p className="text-sm text-slate-500">total XP</p>
        </div>
      </div>

      <Link to="/review" className="card flex items-center gap-4 hover:border-brand-500">
        <Dumbbell className="h-10 w-10 text-accent-500" />
        <div>
          <p className="text-2xl font-bold">{progress.dueReviews}</p>
          <p className="text-sm text-slate-500">reviews due</p>
        </div>
      </Link>
    </div>
  );
}

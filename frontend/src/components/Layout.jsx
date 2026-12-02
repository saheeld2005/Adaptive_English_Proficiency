// Sidebar + top bar shared by every page that needs a logged-in user.
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Dumbbell,
  FileQuestion,
  Flame,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Sun,
  TrendingUp,
  Trophy,
  User,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../AuthContext';

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/learn', label: 'Learn', icon: GraduationCap },
  { to: '/review', label: 'Practice', icon: Dumbbell },
  { to: '/tests', label: 'Tests', icon: ListChecks },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/profile', label: 'Profile', icon: User },
];

const adminLinks = [
  { to: '/admin', label: 'Admin Stats', icon: BarChart3 },
  { to: '/admin/analytics', label: 'Analytics', icon: TrendingUp },
  { to: '/admin/questions', label: 'Questions', icon: FileQuestion },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(localStorage.getItem('theme') === 'dark');
  const [progress, setProgress] = useState(null);
  const location = useLocation();

  // Refresh the streak / XP chip whenever the page changes. The lesson and review pages
  // also fire a 'progress-changed' event after saving, so it updates straight away.
  useEffect(() => {
    function refresh() {
      api.get('/progress').then(setProgress).catch(() => setProgress(null));
    }
    refresh();
    window.addEventListener('progress-changed', refresh);
    return () => window.removeEventListener('progress-changed', refresh);
  }, [location.pathname]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  }

  function handleLogout() {
    logout();
    navigate('/');
  }

  function linkClass({ isActive }) {
    return `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
      isActive
        ? 'bg-brand-600 text-white'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
    }`;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Sidebar - slides in on mobile, always visible on desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200 bg-white p-4 transition-transform dark:border-slate-700 dark:bg-slate-800 lg:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-8 flex items-center justify-between">
          <Link to="/dashboard" className="text-xl font-bold text-brand-600">
            Lingua<span className="text-accent-500">Pro</span>
          </Link>
          <button className="lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={linkClass} onClick={() => setMenuOpen(false)}>
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}

          {user.role === 'admin' && (
            <>
              <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase text-slate-400">Admin</p>
              {adminLinks.map(({ to, label, icon: Icon }) => (
                // "end" stops /admin from also matching /admin/questions
                <NavLink key={to} to={to} end className={linkClass} onClick={() => setMenuOpen(false)}>
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </>
          )}
        </nav>
      </aside>

      <div className="lg:pl-64">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 dark:border-slate-700 dark:bg-slate-800">
          <button className="lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>

          <div className="ml-auto flex items-center gap-4">
            {progress && (
              <Link to="/learn" className="flex items-center gap-3 text-sm font-semibold" title="Streak and XP">
                <span className="flex items-center gap-1 text-orange-500">
                  <Flame className="h-5 w-5" /> {progress.streak}
                </span>
                <span className="flex items-center gap-1 text-amber-500">
                  <Zap className="h-5 w-5" /> {progress.totalXp}
                </span>
              </Link>
            )}
            <button onClick={toggleTheme} aria-label="Toggle dark mode">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <span className="text-sm font-medium">{user.name}</span>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl p-5 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

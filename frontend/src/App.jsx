// Every route in the app lives here.
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext';
import Layout from './components/Layout';

import Home from './pages/Home';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import Tests from './pages/Tests';
import TakeTest from './pages/TakeTest';
import Result from './pages/Result';
import Leaderboard from './pages/Leaderboard';
import Learn from './pages/Learn';
import Lesson from './pages/Lesson';
import Review from './pages/Review';
import Profile from './pages/Profile';
import AdminQuestions from './pages/AdminQuestions';
import AdminDashboard from './pages/AdminDashboard';
import AdminAnalytics from './pages/AdminAnalytics';
import NotFound from './pages/NotFound';

// Sends visitors to the login page if they are not signed in.
function Protected({ children, adminOnly = false }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <p className="p-10 text-center text-slate-500">Loading...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (adminOnly && user.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />

      {/* Pages that need a logged-in user */}
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/learn" element={<Learn />} />
        <Route path="/lessons/:id" element={<Lesson />} />
        <Route path="/review" element={<Review />} />
        <Route path="/tests" element={<Tests />} />
        <Route path="/tests/:id" element={<TakeTest />} />
        <Route path="/results/:id" element={<Result />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/profile" element={<Profile />} />
      </Route>

      {/* Admin-only pages */}
      <Route
        element={
          <Protected adminOnly>
            <Layout />
          </Protected>
        }
      >
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/analytics" element={<AdminAnalytics />} />
        <Route path="/admin/questions" element={<AdminQuestions />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

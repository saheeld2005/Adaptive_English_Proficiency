// Tests for pages and shared components. The API is replaced by a fake.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../api';
import TodayStats from '../components/TodayStats';
import Learn from '../pages/Learn';
import Lesson from '../pages/Lesson';
import Review from '../pages/Review';
import Leaderboard from '../pages/Leaderboard';
import AdminAnalytics from '../pages/AdminAnalytics';
import { Route, Routes } from 'react-router-dom';

// Opt in to React Router v7 behaviour, which also silences its upgrade warnings.
const future = { v7_startTransition: true, v7_relativeSplatPath: true };

vi.mock('../api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const progress = {
  totalXp: 120, todayXp: 10, dailyGoal: 20, streak: 3, dueReviews: 2, mastered: 0,
  achievements: [],
};

const path = {
  languages: ['English', 'Spanish'],
  language: 'English',
  units: [
    {
      id: 1, title: 'Everyday basics', level: 'A1',
      lessons: [
        { id: 1, title: 'Greetings', xpReward: 10, exerciseCount: 5, bestAccuracy: 80, status: 'completed' },
        { id: 2, title: 'Numbers and time', xpReward: 10, exerciseCount: 5, bestAccuracy: null, status: 'unlocked' },
        { id: 3, title: 'At the café', xpReward: 10, exerciseCount: 5, bestAccuracy: null, status: 'locked' },
      ],
    },
  ],
};

// Renders a page inside a router, the way App.jsx does.
function renderAt(url, routePath, element) {
  return render(
    <MemoryRouter initialEntries={[url]} future={future}>
      <Routes>
        <Route path={routePath} element={element} />
        <Route path="*" element={<p>other page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('TodayStats', () => {
  test('shows streak, XP, reviews due and progress towards the goal', () => {
    render(<MemoryRouter future={future}><TodayStats progress={progress} /></MemoryRouter>);
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByText('10 / 20 XP')).toBeTruthy();
    expect(screen.getByText('10 XP to go')).toBeTruthy();
  });

  test('says when the daily goal is reached and caps the bar at 100%', () => {
    const { container } = render(
      <MemoryRouter future={future}><TodayStats progress={{ ...progress, todayXp: 35 }} /></MemoryRouter>
    );
    expect(screen.getByText('Goal reached today!')).toBeTruthy();
    expect(container.querySelector('.bg-amber-400').style.width).toBe('100%');
  });
});

describe('Learn page', () => {
  beforeEach(() => {
    api.get.mockImplementation((url) => Promise.resolve(url.startsWith('/progress') ? progress : path));
  });

  test('completed and open lessons are links; locked ones are not', async () => {
    renderAt('/learn', '/learn', <Learn />);

    const greetings = (await screen.findByText('Greetings')).closest('a');
    expect(greetings.getAttribute('href')).toBe('/lessons/1');
    expect(screen.getByText('Best score 80% · practise again')).toBeTruthy();

    expect(screen.getByText('Numbers and time').closest('a').getAttribute('href')).toBe('/lessons/2');

    expect(screen.getByText('At the café').closest('a')).toBeNull();
    expect(screen.getByText('Finish the lesson before this one')).toBeTruthy();
  });

  test('switching language reloads the path and is remembered', async () => {
    renderAt('/learn', '/learn', <Learn />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Spanish' }));

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/learn/path?language=Spanish'));
    expect(localStorage.getItem('learn-language')).toBe('Spanish');
  });
});

describe('Lesson page', () => {
  test('a locked lesson shows the server message and a way back', async () => {
    api.get.mockRejectedValue(new Error('Finish the previous lesson first'));
    renderAt('/lessons/3', '/lessons/:id', <Lesson />);

    expect(await screen.findByText('Finish the previous lesson first')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to the path' }).getAttribute('href')).toBe('/learn');
  });

  test('finishing a lesson saves it, shows the summary and refreshes the streak chip', async () => {
    api.get.mockResolvedValue({
      id: 1, title: 'Greetings', unitTitle: 'Everyday basics', language: 'English', xpReward: 10,
      exercises: [{ id: 1, type: 'mcq', prompt: 'Which of these is a greeting?', options: ['Hello', 'Table'] }],
    });
    api.post.mockImplementation((url) => Promise.resolve(
      url.endsWith('/check')
        ? { correct: true, correctAnswer: 'Hello' }
        : { correct: 1, total: 1, accuracy: 100, xpEarned: 15, streak: 1, mistakes: 0, newAchievements: [] }
    ));
    const progressChanged = vi.fn();
    window.addEventListener('progress-changed', progressChanged);

    renderAt('/lessons/1', '/lessons/:id', <Lesson />);
    fireEvent.click(await screen.findByText('Hello'));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));

    expect(await screen.findByText('Lesson complete!')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/learn/lessons/1/complete', { answers: { 1: 'Hello' }, skipped: [] });
    expect(screen.getByText('+15')).toBeTruthy();
    expect(progressChanged).toHaveBeenCalled();
    // no mistakes, so no "practise your mistakes" button
    expect(screen.queryByText('Practise your mistakes')).toBeNull();

    window.removeEventListener('progress-changed', progressChanged);
  });
});

describe('Review page', () => {
  test('says when nothing is due', async () => {
    api.get.mockResolvedValue({ exercises: [] });
    renderAt('/review', '/review', <Review />);
    expect(await screen.findByText('All caught up')).toBeTruthy();
  });

  test('counts the items that are due', async () => {
    api.get.mockResolvedValue({
      exercises: [
        { id: 7, type: 'fill_blank', prompt: 'I ___ a student.', options: [] },
        { id: 8, type: 'mcq', prompt: 'Pick one', options: ['a', 'b'] },
      ],
    });
    renderAt('/review', '/review', <Review />);
    expect(await screen.findByText(/2 items due/)).toBeTruthy();
  });
});

describe('Leaderboard', () => {
  test('two learners with the same name both show, without React warnings', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.get.mockImplementation((url) => Promise.resolve(
      url === '/leaderboard/weekly'
        ? [{ name: 'Priya Sharma', xp: 40 }, { name: 'Priya Sharma', xp: 12 }]
        : []
    ));

    renderAt('/leaderboard', '/leaderboard', <Leaderboard />);
    await screen.findByText('40 XP');
    expect(screen.getAllByText('Priya Sharma')).toHaveLength(2);
    expect(errors.mock.calls.some((call) => String(call[0]).includes('same key'))).toBe(false);
    errors.mockRestore();
  });

  test('switches to best test scores', async () => {
    api.get.mockImplementation((url) => Promise.resolve(
      url === '/leaderboard' ? [{ name: 'Marco', score: 88, tests_completed: '3' }] : []
    ));
    renderAt('/leaderboard', '/leaderboard', <Leaderboard />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Best test scores' }));
    expect(await screen.findByText('88%')).toBeTruthy();
  });
});

describe('AdminAnalytics', () => {
  const analytics = {
    thisWeek: { activeLearners: 9, xp: 1450, lessonsCompleted: 6, testsTaken: 11 },
    dailyActivity: Array.from({ length: 28 }, (_, i) => ({ label: 'Day ' + (i + 1), learners: i % 5, xp: i * 10 })),
    weeklyScores: [{ label: 'Nov 9', score: 55, attempts: 4 }, { label: 'Nov 16', score: 63, attempts: 6 }],
    languages: [{ language: 'Spanish', attempts: 12, learners: 4, averageScore: 66, passRate: 83 }],
    levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level, i) => ({ level, learners: i })),
    skills: [{ skill: 'Listening', score: 48 }, { skill: 'Grammar', score: 71 }],
    mostMissed: [{ id: 7, prompt: 'Que significa "la biblioteca"?', section: 'Vocabulary', language: 'Spanish', learners: 3 }],
  };

  test('shows the weekly numbers, per-language results and most-missed questions', async () => {
    api.get.mockResolvedValue(analytics);
    renderAt('/admin/analytics', '/admin/analytics', <AdminAnalytics />);
    expect(await screen.findByText('1450')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/admin/analytics');
    expect(screen.getByText('Spanish')).toBeTruthy();
    expect(screen.getByText('83%')).toBeTruthy();
    expect(screen.getByText('Listening')).toBeTruthy();
    expect(screen.getByText('Que significa "la biblioteca"?')).toBeTruthy();
    expect(screen.getByText('3 learners')).toBeTruthy();
    expect(screen.getByTitle('Day 28: 2')).toBeTruthy(); // one bar per day
  });

  test('an empty platform shows friendly placeholders instead of crashing', async () => {
    api.get.mockResolvedValue({
      ...analytics,
      thisWeek: { activeLearners: 0, xp: 0, lessonsCompleted: 0, testsTaken: 0 },
      weeklyScores: [], languages: [], skills: [], mostMissed: [],
    });
    renderAt('/admin/analytics', '/admin/analytics', <AdminAnalytics />);
    expect(await screen.findByText('No tests taken yet.')).toBeTruthy();
    expect(screen.getByText('No mistakes recorded yet.')).toBeTruthy();
    expect(screen.getByText('No scores yet.')).toBeTruthy();
  });
});

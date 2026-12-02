// Tests for the route guards in App.jsx: who may see which page.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { useAuth } from '../AuthContext';
import { api } from '../api';

// Opt in to React Router v7 behaviour, which also silences its upgrade warnings.
const future = { v7_startTransition: true, v7_relativeSplatPath: true };

vi.mock('../api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));
vi.mock('../AuthContext', () => ({ useAuth: vi.fn() }));

const learner = { id: 2, name: 'Test Learner', email: 'l@test.com', role: 'user' };
const admin = { id: 1, name: 'Admin User', email: 'a@test.com', role: 'admin' };

function renderApp(url) {
  return render(
    <MemoryRouter initialEntries={[url]} future={future}>
      <App />
    </MemoryRouter>
  );
}

describe('route protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Pages wait for data forever, so the test only sees which page was chosen.
    api.get.mockReturnValue(new Promise(() => {}));
  });

  test('while the session is being checked, nobody is redirected', () => {
    useAuth.mockReturnValue({ user: null, loading: true });
    renderApp('/dashboard');
    expect(screen.getByText('Loading...')).toBeTruthy();
  });

  test('a logged-out visitor is sent to the login page', () => {
    useAuth.mockReturnValue({ user: null, loading: false, login: vi.fn() });
    renderApp('/learn');
    expect(screen.getByText('Welcome back')).toBeTruthy();
  });

  test('a learner can open the learning path', () => {
    useAuth.mockReturnValue({ user: learner, loading: false, logout: vi.fn() });
    renderApp('/learn');
    expect(screen.getByText('Loading your path...')).toBeTruthy();
  });

  test('a learner cannot open admin pages and is sent to the dashboard', () => {
    useAuth.mockReturnValue({ user: learner, loading: false, logout: vi.fn() });
    renderApp('/admin/questions');
    expect(screen.getByText('Loading your dashboard...')).toBeTruthy();
    expect(screen.queryByText('Question bank')).toBeNull();
  });

  test('an admin sees the admin links in the sidebar', () => {
    useAuth.mockReturnValue({ user: admin, loading: false, logout: vi.fn() });
    renderApp('/dashboard');
    expect(screen.getByRole('link', { name: /Admin Stats/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Analytics/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Questions/ })).toBeTruthy();
  });

  test('a learner does not see the admin links', () => {
    useAuth.mockReturnValue({ user: learner, loading: false, logout: vi.fn() });
    renderApp('/dashboard');
    expect(screen.queryByRole('link', { name: /Admin Stats/ })).toBeNull();
  });

  test('only one admin link is active at a time', () => {
    useAuth.mockReturnValue({ user: admin, loading: false, logout: vi.fn() });
    renderApp('/admin/questions');
    const statsLink = screen.getByRole('link', { name: /Admin Stats/ });
    const questionsLink = screen.getByRole('link', { name: /Questions/ });
    expect(questionsLink.className).toContain('bg-brand-600');
    expect(statsLink.className).not.toContain('bg-brand-600');
  });

  test('unknown pages show the 404 page', () => {
    useAuth.mockReturnValue({ user: null, loading: false });
    renderApp('/does-not-exist');
    expect(screen.getByText('404')).toBeTruthy();
  });
});

// Tests for the lesson / review exercise player.
// The API is replaced by a fake so each test decides what the server "says".
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ExercisePlayer, { SessionSummary } from '../components/ExercisePlayer';
import { api } from '../api';

vi.mock('../api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const mcq = { id: 1, type: 'mcq', prompt: 'Which of these is a greeting?', options: ['Hello', 'Table'], language: 'English' };
const fill = { id: 2, type: 'fill_blank', prompt: 'I ___ a student.', options: [], language: 'English' };
const tiles = { id: 3, type: 'word_order', prompt: 'Ask someone for their name', options: ['name', 'What', 'your', 'is'], language: 'English' };
const speak = { id: 4, type: 'speak', prompt: 'Say this sentence', options: [], speakText: 'How are you today', language: 'English' };
const listen = { id: 5, type: 'listen_type', prompt: 'Type what you hear', options: [], speakText: 'Good morning', language: 'English' };

const checkButton = () => screen.getByRole('button', { name: 'Check' });

describe('ExercisePlayer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('Check stays disabled until an answer is chosen', () => {
    render(<ExercisePlayer exercises={[mcq]} onFinish={vi.fn()} />);
    expect(checkButton().disabled).toBe(true);
    fireEvent.click(screen.getByText('Hello'));
    expect(checkButton().disabled).toBe(false);
  });

  test('a correct answer shows the green banner, then moves on', async () => {
    api.post.mockResolvedValue({ correct: true, correctAnswer: 'Hello' });
    render(<ExercisePlayer exercises={[mcq, fill]} onFinish={vi.fn()} />);

    fireEvent.click(screen.getByText('Hello'));
    fireEvent.click(checkButton());

    expect(await screen.findByText('Correct!')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/learn/exercises/1/check', { answer: 'Hello' });

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('I ___ a student.')).toBeTruthy();
  });

  test('a wrong answer shows the correct one', async () => {
    api.post.mockResolvedValue({ correct: false, correctAnswer: 'am' });
    render(<ExercisePlayer exercises={[fill]} onFinish={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'is' } });
    fireEvent.click(checkButton());

    expect(await screen.findByText('Not quite')).toBeTruthy();
    expect(screen.getByText('am')).toBeTruthy();
  });

  test('word tiles build the sentence in the order tapped, and can be removed', async () => {
    api.post.mockResolvedValue({ correct: true, correctAnswer: 'What is your name' });
    render(<ExercisePlayer exercises={[tiles]} onFinish={vi.fn()} />);

    for (const word of ['What', 'is', 'name']) fireEvent.click(screen.getByRole('button', { name: word }));
    // tap "name" again (now in the answer row) to take it back, then add the right words
    fireEvent.click(screen.getAllByRole('button', { name: 'name' })[0]);
    for (const word of ['your', 'name']) fireEvent.click(screen.getByRole('button', { name: word }));

    fireEvent.click(checkButton());
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/learn/exercises/3/check', { answer: 'What is your name' }));
  });

  test('Enter checks, Enter again finishes, and every answer is sent at the end', async () => {
    api.post.mockResolvedValue({ correct: true, correctAnswer: 'x' });
    const onFinish = vi.fn();
    render(<ExercisePlayer exercises={[mcq, fill]} onFinish={onFinish} />);

    fireEvent.click(screen.getByText('Hello'));
    fireEvent.click(checkButton());
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));

    const input = screen.getByLabelText('Your answer');
    fireEvent.change(input, { target: { value: 'am' } });
    fireEvent.submit(input.closest('form'));                 // Enter
    await screen.findByText('Correct!');
    fireEvent.submit(input.closest('form'));                 // Enter again

    expect(onFinish).toHaveBeenCalledWith({ answers: { 1: 'Hello', 2: 'am' }, skipped: [] });
  });

  test('without speech support, speaking can be skipped', () => {
    const onFinish = vi.fn();
    render(<ExercisePlayer exercises={[speak]} onFinish={onFinish} />);

    // jsdom, like Firefox, has no speech recognition
    expect(screen.getByText(/Speech recognition needs Chrome or Edge/)).toBeTruthy();
    expect(screen.getByText('How are you today')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: "Can't speak now" }));
    expect(onFinish).toHaveBeenCalledWith({ answers: {}, skipped: [4] });
  });

  test('without audio support, listening explains how to skip', () => {
    render(<ExercisePlayer exercises={[listen]} onFinish={vi.fn()} />);
    expect(screen.getByText(/Your browser cannot play speech/)).toBeTruthy();
    expect(screen.getByRole('button', { name: "Can't listen now" })).toBeTruthy();
  });

  test('the progress bar moves with each exercise', async () => {
    api.post.mockResolvedValue({ correct: true, correctAnswer: 'Hello' });
    render(<ExercisePlayer exercises={[mcq, fill]} onFinish={vi.fn()} />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');

    fireEvent.click(screen.getByText('Hello'));
    fireEvent.click(checkButton());
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
  });
});

describe('SessionSummary', () => {
  test('shows XP, accuracy, streak and new achievements', () => {
    const result = {
      correct: 4, total: 5, accuracy: 80, xpEarned: 10, streak: 3,
      newAchievements: [{ id: 'first-lesson', title: 'First steps', description: 'Complete your first lesson' }],
    };
    render(<SessionSummary title="Lesson complete!" result={result} />);
    expect(screen.getByText('+10')).toBeTruthy();
    expect(screen.getByText('80%')).toBeTruthy();
    expect(screen.getByText('4 of 5 correct')).toBeTruthy();
    expect(screen.getByText('First steps')).toBeTruthy();
  });
});

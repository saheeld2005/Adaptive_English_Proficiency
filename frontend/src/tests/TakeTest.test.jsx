// Tests for the timed proficiency test page. Fake timers let the countdown run instantly.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import TakeTest from '../pages/TakeTest';
import { api } from '../api';

// Opt in to React Router v7 behaviour, which also silences its upgrade warnings.
const future = { v7_startTransition: true, v7_relativeSplatPath: true };

vi.mock('../api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

// A 3-second test with one grammar question and a writing task.
const testInfo = { id: 1, title: 'English test', duration_minutes: 0.05 };
const questions = [
  { id: 2, section: 'Grammar', prompt: 'She ___ working here since 2019.', options: ['has been', 'have been'], audio_url: null },
  { id: 4, section: 'Writing', prompt: 'Describe a place you would like to visit.', options: [], audio_url: null },
];

function renderTest() {
  return render(
    <MemoryRouter initialEntries={['/tests/1']} future={future}>
      <Routes>
        <Route path="/tests/:id" element={<TakeTest />} />
        <Route path="/results/:id" element={<p>result page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

// Moves the fake clock forward one second at a time, letting React re-render in between.
async function tick(seconds) {
  for (let i = 0; i < seconds; i++) {
    await act(async () => { vi.advanceTimersByTime(1000); });
  }
}

describe('TakeTest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    api.get.mockImplementation((url) => Promise.resolve(url.endsWith('/questions') ? questions : testInfo));
    api.post.mockResolvedValue({ id: 42 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('shows the countdown and moves on automatically after an answer', async () => {
    renderTest();
    await act(async () => {}); // let the test load

    expect(screen.getByText('0:03')).toBeTruthy();
    fireEvent.click(screen.getByText('has been'));
    await act(async () => { vi.advanceTimersByTime(400); }); // auto-advance after 350 ms
    expect(screen.getByText('Describe a place you would like to visit.')).toBeTruthy();
  });

  test('when time runs out it submits the LATEST answers, then opens the result', async () => {
    renderTest();
    await act(async () => {});

    fireEvent.click(screen.getByText('has been'));
    await act(async () => { vi.advanceTimersByTime(400); });
    fireEvent.change(screen.getByPlaceholderText('Write your answer here...'), { target: { value: 'Paris is lovely' } });

    await tick(4);

    // If the timer used stale state, this would be { answers: {}, writing: '' }.
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/tests/1/submit', { answers: { 2: 'has been' }, writing: 'Paris is lovely' });
    expect(screen.getByText('result page')).toBeTruthy();
  });

  test('the word counter counts words, not spaces', async () => {
    renderTest();
    await act(async () => {});
    fireEvent.click(screen.getByText('Skip'));

    fireEvent.change(screen.getByPlaceholderText('Write your answer here...'), { target: { value: '  one  two three   ' } });
    expect(screen.getByText('3 words')).toBeTruthy();
  });

  describe('listening question read aloud', () => {
    const listening = {
      id: 3, section: 'Listening', prompt: 'What time does the train leave?', options: ['09:15', '09:50'],
      audio_url: null, speak_text: 'The next train will leave at nine fifty.',
    };

    beforeEach(() => {
      api.get.mockImplementation((url) => Promise.resolve(
        url.endsWith('/questions') ? [listening] : { ...testInfo, language: 'English' }
      ));
    });

    afterEach(() => {
      delete window.speechSynthesis;
      delete globalThis.SpeechSynthesisUtterance;
    });

    test('plays the announcement in English, at normal and slow speed', async () => {
      window.speechSynthesis = { cancel: vi.fn(), speak: vi.fn() };
      globalThis.SpeechSynthesisUtterance = function (text) { this.text = text; };

      renderTest();
      await act(async () => {});

      fireEvent.click(screen.getByRole('button', { name: /Play the announcement$/ }));
      const spoken = window.speechSynthesis.speak.mock.calls[0][0];
      expect(spoken.text).toBe('The next train will leave at nine fifty.');
      expect(spoken.lang).toBe('en-US');

      fireEvent.click(screen.getByRole('button', { name: 'Play the announcement slowly' }));
      expect(window.speechSynthesis.speak.mock.calls[1][0].rate).toBeLessThan(spoken.rate);
    });

    test('explains what to do when the browser cannot speak', async () => {
      renderTest();
      await act(async () => {});
      expect(screen.getByText(/Try Chrome or Edge for the listening question/)).toBeTruthy();
    });
  });

  test('Finish test submits once, even if clicked twice', async () => {
    renderTest();
    await act(async () => {});
    fireEvent.click(screen.getByText('Skip'));

    const finish = screen.getByRole('button', { name: 'Finish test' });
    fireEvent.click(finish);
    fireEvent.click(finish);
    await act(async () => {});
    expect(api.post).toHaveBeenCalledTimes(1);
  });
});

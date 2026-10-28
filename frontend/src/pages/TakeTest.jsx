// The test itself: a countdown timer, one question at a time, then a writing task.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Clock, Turtle, Volume2 } from 'lucide-react';
import { api } from '../api';
import { canSpeak, speak } from '../speech';

export default function TakeTest() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [test, setTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [writing, setWriting] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Load the test and its questions, then start the clock.
  useEffect(() => {
    Promise.all([api.get(`/tests/${id}`), api.get(`/tests/${id}/questions`)])
      .then(([testData, questionData]) => {
        setTest(testData);
        setQuestions(questionData);
        setSecondsLeft(testData.duration_minutes * 60);
      })
      .catch((err) => setError(err.message));
  }, [id]);

  // Tick once per second, and submit automatically when the time runs out.
  useEffect(() => {
    if (secondsLeft === null || submitting) return;

    if (secondsLeft <= 0) {
      handleSubmit();
      return;
    }

    const timer = setTimeout(() => setSecondsLeft(secondsLeft - 1), 1000);
    return () => clearTimeout(timer);
  });

  const mcqQuestions = questions.filter((q) => q.section !== 'Writing');
  const writingQuestion = questions.find((q) => q.section === 'Writing');
  const onWritingStep = step >= mcqQuestions.length;
  const currentQuestion = mcqQuestions[step];

  function chooseAnswer(questionId, option) {
    setAnswers({ ...answers, [questionId]: option });

    // Move to the next question automatically after a short pause.
    setTimeout(() => setStep((current) => current + 1), 350);
  }

  async function handleSubmit() {
    if (submitting) return;
    setSubmitting(true);

    try {
      const attempt = await api.post(`/tests/${id}/submit`, { answers, writing });
      navigate(`/results/${attempt.id}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  if (error) return <p className="text-red-600">{error}</p>;
  if (!test) return <p className="text-slate-500">Loading test...</p>;

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(secondsLeft % 60).padStart(2, '0');
  const totalSteps = mcqQuestions.length + (writingQuestion ? 1 : 0);
  const wordCount = writing.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header with progress and the timer */}
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-semibold">{test.title}</h1>
          <p className="text-sm text-slate-500">
            Question {Math.min(step + 1, totalSteps)} of {totalSteps}
          </p>
        </div>
        <span
          className={`flex items-center gap-2 rounded-lg px-3 py-2 font-mono font-semibold ${
            secondsLeft < 60 ? 'bg-red-100 text-red-700' : 'bg-brand-50 text-brand-700'
          }`}
        >
          <Clock className="h-4 w-4" />
          {minutes}:{seconds}
        </span>
      </div>

      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className="h-full rounded-full bg-brand-500 transition-all"
          style={{ width: `${(step / totalSteps) * 100}%` }}
        />
      </div>

      {/* Multiple choice question */}
      {!onWritingStep && currentQuestion && (
        <div className="card">
          <p className="text-xs font-semibold uppercase text-accent-600">
            {currentQuestion.section}
          </p>
          <h2 className="mt-2 text-lg font-semibold">{currentQuestion.prompt}</h2>

          {currentQuestion.audio_url && (
            <audio controls src={currentQuestion.audio_url} className="mt-4 w-full">
              Your browser cannot play this audio.
            </audio>
          )}

          {/* Listening questions can also be read aloud by the browser instead of an audio file */}
          {currentQuestion.speak_text &&
            (canSpeak() ? (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => speak(currentQuestion.speak_text, test.language)}
                >
                  <Volume2 className="h-4 w-4" /> Play the announcement
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => speak(currentQuestion.speak_text, test.language, 0.6)}
                  aria-label="Play the announcement slowly"
                >
                  <Turtle className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                Your browser cannot play speech. Try Chrome or Edge for the listening question.
              </p>
            ))}

          <div className="mt-5 space-y-3">
            {currentQuestion.options.map((option) => (
              <button
                key={option}
                onClick={() => chooseAnswer(currentQuestion.id, option)}
                className={`w-full rounded-lg border p-3 text-left text-sm transition-colors ${
                  answers[currentQuestion.id] === option
                    ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700'
                    : 'border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700'
                }`}
              >
                {option}
              </button>
            ))}
          </div>

          <div className="mt-5 flex justify-between">
            <button
              className="btn-secondary"
              onClick={() => setStep(step - 1)}
              disabled={step === 0}
            >
              Back
            </button>
            <button className="btn-secondary" onClick={() => setStep(step + 1)}>
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Writing task */}
      {onWritingStep && (
        <div className="card">
          <p className="text-xs font-semibold uppercase text-accent-600">Writing</p>
          <h2 className="mt-2 text-lg font-semibold">
            {writingQuestion ? writingQuestion.prompt : 'Write a short paragraph about your day.'}
          </h2>

          <textarea
            className="input mt-4 h-56 resize-none"
            placeholder="Write your answer here..."
            value={writing}
            onChange={(e) => setWriting(e.target.value)}
          />

          <div className="mt-2 flex items-center justify-between text-sm text-slate-500">
            <span>{wordCount} words</span>
            <span>Aim for around 120 words.</span>
          </div>

          <div className="mt-5 flex justify-between">
            <button className="btn-secondary" onClick={() => setStep(step - 1)}>
              Back
            </button>
            <button className="btn-primary" onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Submitting...' : 'Finish test'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

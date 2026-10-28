// Admin question bank: filter, add, edit and delete questions.
// A question belongs either to a proficiency test or to a lesson.
import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';

const LANGUAGES = ['English', 'German', 'French', 'Japanese', 'Spanish'];
const DIFFICULTIES = ['A1-A2', 'B1-B2', 'C1-C2'];
const SECTIONS = ['Reading', 'Grammar', 'Vocabulary', 'Listening', 'Writing', 'Speaking'];

const TYPES = {
  mcq: 'Multiple choice',
  fill_blank: 'Fill in the blank',
  word_order: 'Word order (tiles)',
  listen_type: 'Listen and type',
  speak: 'Speak',
};

// What the "answer" field means for each non-multiple-choice type.
const ANSWER_LABELS = {
  fill_blank: 'Missing word(s)',
  word_order: 'Correct sentence (the tiles are its words, split on spaces)',
  listen_type: 'Sentence the browser reads out',
  speak: 'Sentence the learner must say',
};

const emptyForm = {
  testId: '',
  lessonId: '',
  type: 'mcq',
  prompt: '',
  language: 'English',
  difficulty: 'A1-A2',
  section: 'Reading',
  options: '',
  answer: '',
  audioUrl: '',
  speakText: '',
};

export default function AdminQuestions() {
  const [questions, setQuestions] = useState([]);
  const [tests, setTests] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [filters, setFilters] = useState({ language: '', difficulty: '', type: '' });
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/tests').then(setTests).catch(() => setTests([]));
    api.get('/questions/lessons').then(setLessons).catch(() => setLessons([]));
  }, []);

  useEffect(() => {
    loadQuestions();
  }, [filters]);

  async function loadQuestions() {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value) params.set(key, value);
    }

    try {
      setQuestions(await api.get(`/questions?${params}`));
    } catch (err) {
      setError(err.message);
    }
  }

  function startAdd() {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(true);
  }

  function startEdit(question) {
    setForm({
      testId: question.test_id || '',
      lessonId: question.lesson_id || '',
      type: question.type,
      prompt: question.prompt,
      language: question.language,
      difficulty: question.difficulty,
      section: question.section,
      options: question.options.join('\n'),
      answer: question.answer,
      audioUrl: question.audio_url || '',
      speakText: question.speak_text || '',
    });
    setEditingId(question.id);
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const payload = {
      ...form,
      testId: form.testId ? Number(form.testId) : null,
      lessonId: form.lessonId ? Number(form.lessonId) : null,
      options: form.type === 'mcq' ? form.options.split('\n').map((o) => o.trim()).filter(Boolean) : [],
    };

    try {
      if (editingId) {
        await api.put(`/questions/${editingId}`, payload);
      } else {
        await api.post('/questions', payload);
      }
      setShowForm(false);
      loadQuestions();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this question?')) return;
    await api.delete(`/questions/${id}`);
    loadQuestions();
  }

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const lessonName = (id) => {
    const lesson = lessons.find((l) => l.id === id);
    return lesson ? `${lesson.language} · ${lesson.title}` : '';
  };

  const isMcq = form.type === 'mcq';
  const needsOptions = isMcq && form.section !== 'Writing';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Question bank</h1>
          <p className="text-sm text-slate-500">{questions.length} questions in tests and lessons</p>
        </div>
        <button className="btn-primary" onClick={startAdd}>
          <Plus className="h-4 w-4" /> Add question
        </button>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select className="input w-auto" value={filters.language} onChange={(e) => setFilters({ ...filters, language: e.target.value })} aria-label="Filter by language">
          <option value="">All languages</option>
          {LANGUAGES.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select className="input w-auto" value={filters.difficulty} onChange={(e) => setFilters({ ...filters, difficulty: e.target.value })} aria-label="Filter by difficulty">
          <option value="">All difficulties</option>
          {DIFFICULTIES.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select className="input w-auto" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} aria-label="Filter by type">
          <option value="">All types</option>
          {Object.entries(TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {/* Add / edit form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="card space-y-4">
          <h2 className="font-semibold">{editingId ? 'Edit question' : 'New question'}</h2>

          <div>
            <label className="label" htmlFor="q-prompt">Prompt</label>
            <textarea id="q-prompt" className="input h-20 resize-none" value={form.prompt} onChange={update('prompt')} required />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="q-type">Type</label>
              <select id="q-type" className="input" value={form.type} onChange={update('type')}>
                {Object.entries(TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="q-test">Belongs to test</label>
              <select id="q-test" className="input" value={form.testId} onChange={update('testId')}>
                <option value="">None</option>
                {tests.map((test) => <option key={test.id} value={test.id}>{test.title}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="q-lesson">Belongs to lesson</label>
              <select id="q-lesson" className="input" value={form.lessonId} onChange={update('lessonId')}>
                <option value="">None</option>
                {lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>{lesson.language} · {lesson.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="q-language">Language</label>
              <select id="q-language" className="input" value={form.language} onChange={update('language')}>
                {LANGUAGES.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="q-difficulty">Difficulty</label>
              <select id="q-difficulty" className="input" value={form.difficulty} onChange={update('difficulty')}>
                {DIFFICULTIES.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="q-section">Section</label>
              <select id="q-section" className="input" value={form.section} onChange={update('section')}>
                {SECTIONS.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
          </div>

          {needsOptions && (
            <div>
              <label className="label" htmlFor="q-options">Options (one per line)</label>
              <textarea id="q-options" className="input h-24 resize-none" value={form.options} onChange={update('options')} />
            </div>
          )}

          {(needsOptions || !isMcq) && (
            <div>
              <label className="label" htmlFor="q-answer">{isMcq ? 'Correct answer (must match an option)' : ANSWER_LABELS[form.type]}</label>
              <input id="q-answer" className="input" value={form.answer} onChange={update('answer')} required />
            </div>
          )}

          {isMcq && form.section === 'Listening' && (
            <div>
              <label className="label" htmlFor="q-speak">Text the browser reads aloud</label>
              <textarea id="q-speak" className="input h-16 resize-none" value={form.speakText} onChange={update('speakText')} />
              <label className="label mt-3" htmlFor="q-audio">Or an audio file URL</label>
              <input id="q-audio" className="input" value={form.audioUrl} onChange={update('audioUrl')} />
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {editingId ? 'Save changes' : 'Add question'}
            </button>
          </div>
        </form>
      )}

      {/* Question list */}
      <div className="space-y-3">
        {questions.map((question) => (
          <div key={question.id} className="card flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-brand-700">{question.language}</span>
                <span className="rounded-full bg-accent-100 px-2 py-0.5 text-accent-600">{question.section}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{question.difficulty}</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">{TYPES[question.type]}</span>
                {question.lesson_id && (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-700">Lesson: {lessonName(question.lesson_id)}</span>
                )}
              </div>
              <p className="mt-2 font-medium">{question.prompt}</p>
              {question.answer && (
                <p className="mt-1 text-xs text-slate-500">
                  {question.type === 'mcq' ? `${question.options.length} options · ` : ''}Answer: {question.answer}
                </p>
              )}
            </div>

            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => startEdit(question)} aria-label="Edit question">
                <Pencil className="h-4 w-4" />
              </button>
              <button className="btn-danger" onClick={() => handleDelete(question.id)} aria-label="Delete question">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

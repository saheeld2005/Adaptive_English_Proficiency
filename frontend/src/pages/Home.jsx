// Public landing page: hero, features, testimonials, FAQ and footer.
import { Link } from 'react-router-dom';
import { Award, BarChart3, BookOpen, Dumbbell, Flame, Mic } from 'lucide-react';

const features = [
  { icon: BookOpen, title: 'Bite-sized lessons', text: 'A learning path for each language. Short lessons unlock one after another as you progress.' },
  { icon: Mic, title: 'Listen and speak', text: 'Type what you hear and say sentences out loud, checked by the browser speech engine.' },
  { icon: Dumbbell, title: 'Smart review', text: 'Every mistake comes back for practice at the right time, using spaced repetition.' },
  { icon: Flame, title: 'Streaks and XP', text: 'Earn XP, set a daily goal, keep your streak alive and climb the weekly league.' },
  { icon: Award, title: 'CEFR proficiency tests', text: 'Timed tests across reading, grammar, listening and writing, mapped to A1 up to C2.' },
  { icon: BarChart3, title: 'Detailed results', text: 'A score breakdown per skill plus a trend chart of all your past attempts.' },
];

const testimonials = [
  { name: 'Priya S.', text: 'I finally understand which skill is holding my score back. The breakdown made it obvious.' },
  { name: 'Marco L.', text: 'Short tests I can actually finish in a break. The trend chart keeps me going.' },
  { name: 'Aisha K.', text: 'Clean and simple. I took the German test twice and could see the improvement straight away.' },
];

const faqs = [
  { q: 'How long does a test take?', a: 'Most tests take 10 to 15 minutes. The timer is shown on screen while you answer.' },
  { q: 'Which languages can I learn?', a: 'English, German, French, Japanese and Spanish, with lessons and proficiency tests from A1 up to C2.' },
  { q: 'Do I need a microphone?', a: 'Only for speaking exercises, which work in Chrome and Edge. You can skip them if your browser or device does not support speech.' },
  { q: 'How is my score calculated?', a: 'Multiple choice answers are worth 70% and the writing task 30%. Your score maps to a CEFR level.' },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between p-5">
        <span className="text-xl font-bold text-brand-600">
          Lingua<span className="text-accent-500">Pro</span>
        </span>
        <nav className="flex items-center gap-3">
          <Link to="/login" className="btn-secondary">Log in</Link>
          <Link to="/signup" className="btn-primary">Sign up</Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-5 py-20 text-center">
        <h1 className="text-4xl font-bold text-slate-900 dark:text-white sm:text-5xl">
          Find out your real <span className="text-brand-600">language level</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
          LinguaPro gives you a CEFR-aligned assessment across reading, grammar, listening and
          writing, then shows you exactly where you stand.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/signup" className="btn-primary px-6 py-3">Take a free test</Link>
          <a href="#features" className="btn-secondary px-6 py-3">See how it works</a>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-slate-50 py-20 dark:bg-slate-800">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-center text-3xl font-bold">What you get</h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="card">
                <Icon className="h-8 w-8 text-brand-600" />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="text-center text-3xl font-bold">What learners say</h2>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {testimonials.map(({ name, text }) => (
            <div key={name} className="card">
              <p className="text-slate-600 dark:text-slate-300">&ldquo;{text}&rdquo;</p>
              <p className="mt-4 text-sm font-semibold text-brand-600">{name}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-slate-50 py-20 dark:bg-slate-800">
        <div className="mx-auto max-w-3xl px-5">
          <h2 className="text-center text-3xl font-bold">Frequently asked questions</h2>
          <div className="mt-10 space-y-4">
            {faqs.map(({ q, a }) => (
              <details key={q} className="card">
                <summary className="cursor-pointer font-semibold">{q}</summary>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-700">
        <p>LinguaPro Assessment &mdash; final year project</p>
      </footer>
    </div>
  );
}

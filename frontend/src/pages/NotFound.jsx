import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-5 text-center">
      <h1 className="text-5xl font-bold text-brand-600">404</h1>
      <p className="text-slate-500">We could not find that page.</p>
      <Link to="/" className="btn-primary">Back to home</Link>
    </div>
  );
}

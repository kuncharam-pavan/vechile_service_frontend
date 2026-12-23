import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import { CarIllustration } from '../components/illustrations';

export default function NotFoundPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center p-4 text-center animate-fade-in sm:p-6 lg:p-8">
      <div className="relative w-full max-w-md">
        <p className="select-none text-[120px] font-bold leading-none tracking-tighter text-slate-200 sm:text-[160px]" aria-hidden>
          404
        </p>
        <CarIllustration className="absolute inset-x-0 bottom-0 mx-auto h-24 w-auto sm:h-32" title="Car that took a wrong turn" paint="brand" />
        <div className="mx-auto mt-2 h-1 w-3/4 rounded-full bg-gradient-to-r from-transparent via-slate-300 to-transparent" aria-hidden />
      </div>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-slate-900">This page took a wrong turn</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        There is nothing at <span className="break-all font-mono text-slate-700">{pathname}</span>. The link may be
        outdated, or the record may have been removed.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <ArrowLeft size={16} aria-hidden /> Go back
        </button>
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-600"
        >
          <Home size={16} aria-hidden /> Go to start page
        </Link>
      </div>
    </div>
  );
}

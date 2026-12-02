import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center gap-3.5 py-20 text-center">
      <span className="flex h-12 w-12 items-center justify-center border-2 border-ink bg-brand text-white shadow-hard-xs">
        <Compass className="h-6 w-6" aria-hidden />
      </span>
      <p className="micro-label text-brand">404 · Page Not Found</p>
      <h1 className="font-display text-xl font-bold uppercase tracking-tight text-ink">
        That desk drawer does not exist
      </h1>
      <p className="text-xs font-semibold leading-relaxed text-muted">
        The link you opened may have moved or been deleted from your saved product library.
      </p>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-2 border-2 border-ink bg-ink px-4 py-2 text-[11px] font-black uppercase tracking-wide text-white shadow-hard-xs transition-colors hover:bg-brand sm:min-h-10"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to Studio
      </Link>
    </div>
  );
}

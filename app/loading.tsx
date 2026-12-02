import { Loader2 } from "lucide-react";

export default function RootLoading() {
  return (
    <div className="flex min-h-[42vh] items-center justify-center">
      <div className="inline-flex items-center gap-2.5 border-2 border-ink bg-white px-4 py-3 text-xs font-black uppercase tracking-wide text-ink shadow-hard-sm">
        <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden />
        <span>Loading workspace…</span>
      </div>
    </div>
  );
}

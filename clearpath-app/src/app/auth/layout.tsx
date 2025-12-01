import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-slate-50 md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-blue-600 via-blue-500 to-emerald-400 p-10 text-white md:flex">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-white/80">BrightPocket</p>
          <h1 className="mt-4 text-4xl font-semibold">We&rsquo;re here to help, not judge.</h1>
          <p className="mt-3 text-sm text-white/80">
            Clear snapshots of your spending, actionable goals, and a friendly coach cheering you on.
          </p>
        </div>
        <div className="space-y-2 text-sm text-white/80">
          <p>✔ Bank-level security</p>
          <p>✔ Personalized insights</p>
          <p>✔ Community-first mission</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-4 py-12">
        {children}
      </div>
    </div>
  );
}

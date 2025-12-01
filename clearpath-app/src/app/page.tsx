import Link from "next/link";
import { ArrowRight, Check, Shield } from "lucide-react";
import { Card } from "@/components/ui/card";

const valueProps = [
  {
    title: "Connect all your accounts",
    description: "Connect checking, savings, and credit cards with secure Plaid link.",
  },
  {
    title: "See where money goes",
    description: "Auto-categorized spending with colorful, judgment-free snapshots.",
  },
  {
    title: "Set goals & stay on track",
    description: "Friendly nudges, progress bars, and AI tips to keep you motivated.",
  },
];

const steps = [
  { label: "Connect accounts", detail: "Link your banks in seconds." },
  { label: "Tell us your goals", detail: "We keep it judgment-free." },
  { label: "Get insights", detail: "Human tone, AI intelligence." },
];

export default function HomePage() {
  return (
    <div className="bg-slate-50">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">BrightPocket</p>
          <p className="text-lg font-semibold text-slate-900">Finance</p>
        </div>
        <div className="flex items-center gap-3 text-sm font-semibold text-slate-600">
          <Link href="/auth/login" className="text-slate-700">
            Sign in
          </Link>
          <Link
            href="/auth/signup"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white shadow-lg transition hover:bg-blue-700"
          >
            Get started
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-16">
        <section className="rounded-[32px] bg-gradient-to-br from-blue-50 via-slate-50 to-emerald-50 px-8 py-14 shadow-sm">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700">
                <Shield className="h-3 w-3" /> Bank-level security
              </span>
              <h1 className="text-4xl font-semibold leading-tight text-slate-900 md:text-5xl">
                Understand your money.
                <br />
                Build better habits.
              </h1>
              <p className="text-base text-slate-600">
                BrightPocket is the supportive finance companion for community members. Connect every account, spot spending patterns, and get AI-powered coaching that feels human.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link
                  href="/auth/signup"
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-base font-semibold text-white shadow-md transition hover:bg-blue-700"
                >
                  Start for free
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">
                  See product tour
                </Link>
              </div>
            </div>
            <Card className="rounded-[28px] border-slate-100 bg-white/80 shadow-xl">
              <div className="space-y-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Spending snapshot</p>
                  <p className="text-xs text-slate-500">Auto-categorized each day.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {["Housing", "Food", "Transit", "Joy"].map((category, idx) => (
                    <div key={category} className="rounded-2xl bg-slate-50 p-4">
                      <p className="text-xs uppercase text-slate-400">{category}</p>
                      <p className="mt-2 text-2xl font-semibold text-slate-900">${(idx + 2) * 125}</p>
                      <p className="text-xs text-emerald-600">{idx === 1 ? "-18% vs last month" : "+5% trend"}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-slate-100 p-4">
                  <p className="text-sm font-semibold text-slate-900">Goals in motion</p>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Emergency fund</span>
                      <span className="font-semibold text-slate-900">35%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full bg-emerald-500" style={{ width: "35%" }} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Debt payoff</span>
                      <span className="font-semibold text-slate-900">12%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full bg-blue-500" style={{ width: "12%" }} />
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </section>

        <section className="mt-16 grid gap-6 md:grid-cols-3">
          {valueProps.map((prop) => (
            <Card key={prop.title} className="rounded-3xl bg-white/90">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-blue-700">
                  <Check className="h-4 w-4" />
                  {prop.title}
                </div>
                <p className="text-sm text-slate-600">{prop.description}</p>
              </div>
            </Card>
          ))}
        </section>

        <section className="mt-16 grid gap-8 lg:grid-cols-2">
          <Card className="rounded-3xl bg-white/90">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Community impact</p>
            <h2 className="mt-2 text-3xl font-semibold text-slate-900">Money confidence that spreads</h2>
            <p className="mt-3 text-sm text-slate-600">
              When neighbors feel financially secure, entire communities thrive. BrightPocket makes it simple to share anonymized trend data with local partners to design better support programs.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              <li>• Habit-streak nudges keep members feeling accomplished.</li>
              <li>• Insights highlight wins before they highlight overages.</li>
              <li>• Tone stays warm, supportive, and human at every step.</li>
            </ul>
          </Card>
          <Card className="rounded-3xl bg-white/90">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold text-slate-900">Three simple steps</h2>
            <div className="mt-6 space-y-4">
              {steps.map((step, index) => (
                <div key={step.label} className="flex gap-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-sm font-semibold text-blue-700">
                    {index + 1}
                  </div>
                  <div>
                    <p className="text-base font-semibold text-slate-900">{step.label}</p>
                    <p className="text-sm text-slate-600">{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </section>
      </main>

      <footer className="border-t border-slate-100 bg-white/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm text-slate-500">
          <p>© {new Date().getFullYear()} BrightPocket</p>
          <div className="flex gap-4">
            <Link href="#">About</Link>
            <Link href="#">Privacy</Link>
            <Link href="#">Terms</Link>
            <Link href="#">Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

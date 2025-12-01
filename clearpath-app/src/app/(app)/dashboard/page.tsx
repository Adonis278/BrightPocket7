"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { Card } from "@/components/ui/card";
import { ChartCard } from "@/components/ui/chart-card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Tag } from "@/components/ui/tag";
import { formatCurrency, formatPercent } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import { PrimaryButton } from "@/components/ui/primary-button";
import { seedDemoData } from "@/lib/seed-demo";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/context/auth-context";
import type { SummaryDoc, GoalDoc, InsightDoc, TransactionDoc } from "@/lib/types";

const donutGradient = `conic-gradient(#2563eb 0deg 120deg, #22c55e 120deg 220deg, #f59e0b 220deg 290deg, #94a3b8 290deg 360deg)`;

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [summary, setSummary] = useState<SummaryDoc | null>(null);
  const [goals, setGoals] = useState<GoalDoc[]>([]);
  const [insights, setInsights] = useState<InsightDoc[]>([]);
  const [transactions, setTransactions] = useState<TransactionDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!user) return;
    setLoading(true);

    const summaryUnsub = onSnapshot(doc(db, "summaries", user.uid), (snapshot) => {
      setSummary(snapshot.exists() ? ({ id: snapshot.id, ...(snapshot.data() as Omit<SummaryDoc, "id">) }) : null);
      setLoading(false);
    });

    const goalsQuery = query(
      collection(db, "goals"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
    );
    const goalsUnsub = onSnapshot(goalsQuery, (snapshot) => {
      setGoals(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<GoalDoc, "id">) })));
    });

    const insightsQuery = query(
      collection(db, "insights"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(5),
    );
    const insightsUnsub = onSnapshot(insightsQuery, (snapshot) => {
      setInsights(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<InsightDoc, "id">) })));
    });

    const txQuery = query(
      collection(db, "transactions"),
      where("userId", "==", user.uid),
      orderBy("date", "desc"),
      limit(5),
    );
    const txUnsub = onSnapshot(txQuery, (snapshot) => {
      setTransactions(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<TransactionDoc, "id">) })));
    });

    return () => {
      summaryUnsub();
      goalsUnsub();
      insightsUnsub();
      txUnsub();
    };
  }, [user]);

  const hasLiveData = summary || goals.length || transactions.length || insights.length;
  const goalProgress = goals.length ? goals : summary?.goals?.map((goal) => ({
    id: goal.name,
    userId: user?.uid || "",
    name: goal.name,
    targetAmount: 100,
    currentAmount: goal.progress,
    monthlyTarget: 0,
    status: "On track",
  })) || [];

  const categories = summary?.categories ?? [];
  const bills = summary?.bills ?? [];

  const handleSeed = async () => {
    if (!user) return;
    try {
      setSeeding(true);
      await seedDemoData(user.uid);
    } finally {
      setSeeding(false);
    }
  };

  if (authLoading) {
    return (
      <div className="grid gap-4">
        <Card className="h-40 animate-pulse bg-slate-100" />
        <Card className="h-40 animate-pulse bg-slate-100" />
      </div>
    );
  }

  if (!user) {
    return (
      <EmptyState
        title="Sign in to view your dashboard"
        description="Create an account or log in to sync your accounts, track spending, and receive tailored insights."
        actionLabel="Go to auth"
        onAction={() => (window.location.href = "/auth/login")}
      />
    );
  }

  if (loading) {
    return (
      <div className="grid gap-4">
        <Card className="h-40 animate-pulse bg-slate-100" />
        <Card className="h-40 animate-pulse bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!hasLiveData && (
        <Card className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900">No data yet</p>
            <p className="text-sm text-slate-600">Connect accounts and add transactions, or load demo data to explore the UI instantly.</p>
          </div>
          <div className="flex flex-col gap-3 md:flex-row">
            <PrimaryButton onClick={() => router.push("/connect-accounts")}>
              Connect an account
            </PrimaryButton>
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {seeding ? "Loading demo..." : "Load demo data"}
            </button>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Spending this month"
          headline={formatCurrency(summary?.spendingThisMonth ?? 0)}
          change={formatPercent(summary?.changeVsLastMonth ?? 0)}
        >
          <p className="text-sm text-slate-500">Compared to last month</p>
        </ChartCard>
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Goals progress</p>
              <p className="text-xl font-semibold text-slate-900">Keep going!</p>
            </div>
            <Tag className="bg-emerald-50 text-emerald-700">{goalProgress.length} goals</Tag>
          </div>
          <div className="space-y-4">
            {goalProgress.length === 0 && (
              <p className="text-sm text-slate-500">Create a goal to start tracking your progress.</p>
            )}
            {goalProgress.map((goal) => {
              const progress = goal.targetAmount
                ? Math.round((goal.currentAmount / goal.targetAmount) * 100)
                : goal.currentAmount ?? 0;
              return <ProgressBar key={goal.id} value={Math.min(100, Math.max(0, progress))} label={goal.name} />;
            })}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-6 lg:flex-row">
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-500">Spending by category</p>
            <h3 className="text-2xl font-semibold text-slate-900">Where your money went</h3>
            <p className="text-sm text-slate-500">Auto-categorized from your connected accounts.</p>
            <div className="space-y-3">
              {categories.length === 0 && <p className="text-sm text-slate-500">No categories yet.</p>}
              {categories.map((category) => (
                <div key={category.name} className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">{category.name}</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(category.amount)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mx-auto h-48 w-48 rounded-full" style={{ backgroundImage: donutGradient }}>
            <div className="flex h-full items-center justify-center">
              <div className="h-24 w-24 rounded-full bg-white text-center">
                <p className="mt-6 text-xs uppercase tracking-wider text-slate-400">Total</p>
                <p className="text-sm font-semibold text-slate-900">{formatCurrency(summary?.spendingThisMonth ?? 0)}</p>
              </div>
            </div>
          </div>
        </Card>
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">This week’s insights</p>
              <h3 className="text-xl font-semibold text-slate-900">Friendly nudges</h3>
            </div>
            <Tag className="bg-blue-50 text-blue-700">AI coach</Tag>
          </div>
          <div className="space-y-4">
            {insights.length === 0 && <p className="text-sm text-slate-500">Insights will appear after we see a few transactions.</p>}
            {insights.map((insight) => (
              <div key={insight.id} className="rounded-2xl bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-900">{insight.title}</p>
                <p className="mt-1 text-sm text-slate-600">{insight.message}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">Upcoming bills & alerts</h3>
            <Tag className="bg-amber-50 text-amber-700">{bills.length} due soon</Tag>
          </div>
          <div className="space-y-4">
            {bills.length === 0 && <p className="text-sm text-slate-500">Add recurring bills to stay ahead of due dates.</p>}
            {bills.map((bill) => (
              <div key={bill.id} className="flex items-center justify-between rounded-2xl border border-slate-100 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{bill.name}</p>
                  <p className="text-xs text-slate-500">Due {bill.dueDate}</p>
                </div>
                <p className="text-sm font-semibold text-slate-900">{formatCurrency(bill.amount)}</p>
              </div>
            ))}
          </div>
        </Card>
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">Recent transactions</h3>
            <Tag className="bg-slate-100 text-slate-700">Last 5</Tag>
          </div>
          <div className="space-y-4">
            {transactions.length === 0 && <p className="text-sm text-slate-500">Connect an account or add a transaction manually.</p>}
            {transactions.map((txn) => (
              <div key={txn.id} className="flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium text-slate-900">{txn.merchant}</p>
                  <p className="text-xs text-slate-500">{format(new Date(txn.date), "MMM d")}</p>
                </div>
                <p className={txn.amount >= 0 ? "font-semibold text-emerald-600" : "font-semibold text-rose-600"}>
                  {txn.amount >= 0 ? "+" : "-"}
                  {formatCurrency(Math.abs(txn.amount))}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

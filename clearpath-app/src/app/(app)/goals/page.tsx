"use client";

import { useState, useEffect } from "react";
import { Plus, Sparkles } from "lucide-react";
import {
  collection,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
} from "firebase/firestore";
import { Card } from "@/components/ui/card";
import { PrimaryButton } from "@/components/ui/primary-button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatCurrency } from "@/lib/utils";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/context/auth-context";
import type { GoalDoc } from "@/lib/types";

interface GoalFormState {
  name: string;
  target: number;
  monthly: number;
  deadline: string;
}

export default function GoalsPage() {
  const { user } = useAuth();
  const [goals, setGoals] = useState<GoalDoc[]>([]);
  const [form, setForm] = useState<GoalFormState>({
    name: "",
    target: 1000,
    monthly: 100,
    deadline: "2026-01-01",
  });

  useEffect(() => {
    if (!user) return;
    const goalsQuery = query(
      collection(db, "goals"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
    );
    const unsubscribe = onSnapshot(goalsQuery, (snapshot) => {
      setGoals(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<GoalDoc, "id">) })));
    });
    return unsubscribe;
  }, [user]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !form.name.trim()) return;
    await addDoc(collection(db, "goals"), {
      userId: user.uid,
      name: form.name,
      targetAmount: form.target,
      currentAmount: 0,
      monthlyTarget: form.monthly,
      deadline: form.deadline,
      status: "New",
      createdAt: new Date().toISOString(),
    });
    setForm({ name: "", target: 1000, monthly: 100, deadline: "2026-01-01" });
  };

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-6 md:flex-row">
        <div className="flex-1">
          <p className="text-sm font-medium text-slate-500">Your goals</p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-900">Stay on track with gentle nudges</h2>
          <p className="mt-2 text-sm text-slate-600">
            Small, consistent wins add up. Tell us what matters most and we’ll cheer you on with friendly insights.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
            <Sparkles className="h-4 w-4" />
            AI tip: redirect $50/month from subscriptions to goals.
          </div>
        </div>
        <form className="flex-1 space-y-4 rounded-2xl border border-slate-100 bg-slate-50/60 p-4" onSubmit={handleSubmit}>
          <div>
            <label className="text-sm font-medium text-slate-600">Goal name</label>
            <input
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              placeholder="Emergency fund"
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-600">Target amount</label>
              <input
                type="number"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                value={form.target}
                onChange={(event) => setForm((prev) => ({ ...prev, target: Number(event.target.value) }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600">Monthly contribution</label>
              <input
                type="number"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                value={form.monthly}
                onChange={(event) => setForm((prev) => ({ ...prev, monthly: Number(event.target.value) }))}
              />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600">Deadline</label>
            <input
              type="date"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={form.deadline}
              onChange={(event) => setForm((prev) => ({ ...prev, deadline: event.target.value }))}
            />
          </div>
          <PrimaryButton className="w-full" type="submit">
            <Plus className="mr-2 h-4 w-4" /> Add goal
          </PrimaryButton>
        </form>
      </Card>
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {goals.length === 0 && <p className="text-sm text-slate-500">No goals yet. Start with one above.</p>}
        {goals.map((goal) => {
          const progress = goal.targetAmount
            ? Math.round((goal.currentAmount / goal.targetAmount) * 100)
            : 0;
          return (
            <Card key={goal.id} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">{goal.status}</p>
                  <h3 className="text-xl font-semibold text-slate-900">{goal.name}</h3>
                </div>
                <span className="text-xs text-slate-500">{goal.deadline}</span>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Saved</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(goal.currentAmount)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Target</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(goal.targetAmount)}</span>
                </div>
                <ProgressBar value={progress} />
                <p className="text-xs text-slate-500">Save {formatCurrency(goal.monthlyTarget)} / month to stay on track.</p>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

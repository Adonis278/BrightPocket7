"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import { doc, getDoc, getDocFromCache, setDoc } from "firebase/firestore";
import { Card } from "@/components/ui/card";
import { Tag } from "@/components/ui/tag";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useAuth } from "@/context/auth-context";
import { db } from "@/lib/firebase/client";

const steps = ["Profile", "Goals", "Habits"];
const goalOptions = ["Pay off debt", "Emergency fund", "Save for a trip", "Build credit"] as const;
const habitOptions = ["I track my spending", "I rely on credit", "I automate savings", "I avoid budgets"] as const;
const timeHorizonOptions = ["short", "medium", "long"] as const;
const incomeRangeOptions = ["20k-40k", "40k-60k", "60k-80k", "80k+"] as const;

const toneOptions = [
  { value: "gentle", title: "Gentle encouragement", subtitle: "Soft reminders with warmth" },
  { value: "direct", title: "Direct motivation", subtitle: "Clear next steps with urgency" },
] as const;

type ToneValue = (typeof toneOptions)[number]["value"];

type FormState = {
  incomeRange: (typeof incomeRangeOptions)[number];
  confidence: number;
  goals: string[];
  timeHorizon: (typeof timeHorizonOptions)[number];
  habits: string[];
  tone: ToneValue;
};

const defaultForm: FormState = {
  incomeRange: "40k-60k",
  confidence: 3,
  goals: ["Emergency fund"],
  timeHorizon: "medium",
  habits: ["I track my spending"],
  tone: "gentle",
};

const DRAFT_STORAGE_KEY = "brightpocket:onboarding-draft";

type StoredDraft = {
  data: FormState;
  savedAt: string;
};

const readDraftFromStorage = (): StoredDraft | null => {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as StoredDraft;
  } catch (error) {
    console.warn("Failed to parse onboarding draft", error);
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    return null;
  }
};

const saveDraftToStorage = (data: FormState) => {
  if (typeof window === "undefined") {
    return;
  }

  const draft: StoredDraft = {
    data,
    savedAt: new Date().toISOString(),
  };

  window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
};

const clearDraftFromStorage = () => {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(DRAFT_STORAGE_KEY);
};

const isClientOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

const isFirestoreOfflineError = (error: unknown) =>
  error instanceof FirebaseError && (error.code === "unavailable" || /client is offline/i.test(error.message ?? ""));

export default function OnboardingPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(defaultForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [clientOffline, setClientOffline] = useState(isClientOffline());
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const draftSyncingRef = useRef(false);

  useEffect(() => {
    const updateStatus = () => setClientOffline(isClientOffline());

    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  useEffect(() => {
    const storedDraft = readDraftFromStorage();
    if (storedDraft) {
      setForm((prev) => ({ ...prev, ...storedDraft.data }));
      setDraftNotice("We restored the answers you saved while offline. We'll sync them once you're connected.");
    }
  }, []);

  useEffect(() => {
    let active = true;

    const hydrateFromSnapshot = (data: Record<string, unknown>) => {
      setForm((prev) => ({
        ...prev,
        incomeRange: (data.incomeRange as FormState["incomeRange"]) ?? prev.incomeRange,
        confidence: typeof data.confidenceScore === "number" ? data.confidenceScore : prev.confidence,
        goals: Array.isArray(data.goals) && data.goals.length ? (data.goals as string[]) : prev.goals,
        timeHorizon: (data.timeHorizon as FormState["timeHorizon"]) ?? prev.timeHorizon,
        habits: Array.isArray(data.habits) && data.habits.length ? (data.habits as string[]) : prev.habits,
        tone: (data.tonePreference as ToneValue) ?? prev.tone,
      }));
    };

    async function loadProfile() {
      if (!user) {
        setLoading(false);
        return;
      }

      const userRef = doc(db, "users", user.uid);

      try {
        const cachedSnapshot = await getDocFromCache(userRef).catch(() => null);
        if (cachedSnapshot?.exists()) {
          hydrateFromSnapshot(cachedSnapshot.data());
        }

        const snapshot = await getDoc(userRef);
        if (snapshot.exists() && active) {
          hydrateFromSnapshot(snapshot.data());
        }
      } catch (error) {
        console.error("Failed to load onboarding data", error);
        if (!active) {
          return;
        }
        if (isFirestoreOfflineError(error)) {
          setLoadError("You're offline, so we're showing the starter defaults. You can keep going and we'll sync later.");
        } else {
          setLoadError("We couldn't load your previous answers. Feel free to keep going with fresh info.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user || clientOffline) {
      return;
    }

    const storedDraft = readDraftFromStorage();
    if (!storedDraft || draftSyncingRef.current) {
      return;
    }

    draftSyncingRef.current = true;

    const syncDraft = async () => {
      try {
        await setDoc(
          doc(db, "users", user.uid),
          {
            incomeRange: storedDraft.data.incomeRange,
            confidenceScore: storedDraft.data.confidence,
            goals: storedDraft.data.goals,
            timeHorizon: storedDraft.data.timeHorizon,
            habits: storedDraft.data.habits,
            tonePreference: storedDraft.data.tone,
            onboardingComplete: true,
            updatedAt: storedDraft.savedAt ?? new Date().toISOString(),
          },
          { merge: true },
        );
        clearDraftFromStorage();
        setDraftNotice("All caught up! We synced your offline answers.");
      } catch (error) {
        console.error("Failed to sync offline onboarding draft", error);
        setDraftNotice("We're holding onto your offline answers and will keep trying to sync them.");
      } finally {
        draftSyncingRef.current = false;
      }
    };

    void syncDraft();
  }, [clientOffline, user]);

  const updateArrayField = (field: "goals" | "habits", value: string) => {
    setForm((prev) => {
      const nextValues = prev[field].includes(value)
        ? prev[field].filter((item) => item !== value)
        : [...prev[field], value];

      return {
        ...prev,
        [field]: nextValues,
      } as FormState;
    });
  };

  const handleFinish = async () => {
    if (!user) {
      router.push("/auth/signup");
      return;
    }

    setSaving(true);
    setSubmitError(null);

    try {
      if (clientOffline) {
        saveDraftToStorage(form);
        setDraftNotice("You're offline, but we saved these answers locally and will sync once you're back online.");
        setSubmitError("Reconnect whenever you're ready—we'll sync these answers automatically.");
        return;
      }

      await setDoc(
        doc(db, "users", user.uid),
        {
          incomeRange: form.incomeRange,
          confidenceScore: form.confidence,
          goals: form.goals,
          timeHorizon: form.timeHorizon,
          habits: form.habits,
          tonePreference: form.tone,
          onboardingComplete: true,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      clearDraftFromStorage();

      router.push("/connect-accounts");
    } catch (error) {
      console.error("Failed to save onboarding answers", error);
      if (isFirestoreOfflineError(error)) {
        setSubmitError("Looks like you're offline. Reconnect to sync your answers.");
      } else {
        setSubmitError("We couldn't save your answers. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  const nextStep = () => {
    if (step === steps.length - 1) {
      void handleFinish();
    } else {
      setStep((prev) => prev + 1);
    }
  };

  const prevStep = () => setStep((prev) => Math.max(0, prev - 1));

  if (loading || authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-slate-50 to-emerald-50 px-4 py-12">
        <div className="mx-auto max-w-3xl">
          <Card className="space-y-4">
            <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
            <div className="h-8 w-2/3 animate-pulse rounded bg-slate-200" />
            <div className="h-32 animate-pulse rounded bg-slate-100" />
            <div className="flex justify-between">
              <div className="h-8 w-20 animate-pulse rounded bg-slate-200" />
              <div className="h-10 w-32 animate-pulse rounded bg-slate-300" />
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-slate-50 to-emerald-50 px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-4">
        {clientOffline && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            You&apos;re offline. We&apos;ll save these answers once you&apos;re back online.
          </div>
        )}

        {draftNotice && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
            {draftNotice}
          </div>
        )}

        <div className="flex items-center justify-between text-sm font-semibold text-slate-500">
          {steps.map((label, index) => (
            <div key={label} className="flex flex-1 items-center gap-2">
              <div className={`flex h-8 w-8 items-center justify-center rounded-full ${index <= step ? "bg-blue-600 text-white" : "bg-white text-slate-400"}`}>
                {index + 1}
              </div>
              <span>{label}</span>
              {index < steps.length - 1 ? <div className="h-px flex-1 bg-slate-200" /> : null}
            </div>
          ))}
        </div>

        <Card className="space-y-6">
          {loadError && <div className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-700">{loadError}</div>}

          <div>
            <Tag className="bg-blue-50 text-blue-700">Step {step + 1} of {steps.length}</Tag>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900">
              {step === 0 && "Tell us about your money comfort level"}
              {step === 1 && "What goals should we cheer for?"}
              {step === 2 && "Help us tailor the right tone"}
            </h1>
            <p className="mt-2 text-sm text-slate-600">We keep everything judgment-free and private.</p>
          </div>

          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-600">Approx monthly income</label>
                <select
                  className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-3"
                  value={form.incomeRange}
                  onChange={(event) => setForm((prev) => ({ ...prev, incomeRange: event.target.value as FormState["incomeRange"] }))}
                >
                  {incomeRangeOptions.map((range) => (
                    <option key={range} value={range}>
                      {range === "80k+" ? "$80k+" : `$${range.replace("-", " - $")}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">Financial confidence</label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={form.confidence}
                  onChange={(event) => setForm((prev) => ({ ...prev, confidence: Number(event.target.value) }))}
                  className="mt-2 w-full"
                />
                <p className="mt-2 text-sm text-slate-600">{form.confidence} / 5</p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-600">Select goals</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {goalOptions.map((goal) => (
                    <button
                      key={goal}
                      type="button"
                      onClick={() => updateArrayField("goals", goal)}
                      className={`rounded-full px-4 py-2 text-sm font-medium ${form.goals.includes(goal) ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}
                    >
                      {goal}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-600">Time horizon</p>
                <div className="mt-2 flex gap-2">
                  {timeHorizonOptions.map((horizon) => (
                    <button
                      key={horizon}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, timeHorizon: horizon }))}
                      className={`flex-1 rounded-2xl px-4 py-3 text-sm font-semibold ${form.timeHorizon === horizon ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                    >
                      {`${horizon.charAt(0).toUpperCase() + horizon.slice(1)} term`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-600">Money habits</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {habitOptions.map((habit) => (
                    <button
                      key={habit}
                      type="button"
                      onClick={() => updateArrayField("habits", habit)}
                      className={`rounded-full px-4 py-2 text-sm font-medium ${form.habits.includes(habit) ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
                    >
                      {habit}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-600">Preferred tone</p>
                <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                  {toneOptions.map((toneOption) => {
                    const selected = form.tone === toneOption.value;
                    return (
                      <button
                        key={toneOption.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setForm((prev) => ({ ...prev, tone: toneOption.value }))}
                        className={`flex flex-1 flex-col rounded-2xl border-2 px-4 py-3 text-left transition hover:border-blue-400 ${
                          selected ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white"
                        }`}
                      >
                        <span className="flex items-center justify-between text-sm font-semibold text-slate-900">
                          {toneOption.title}
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                              selected ? "border-blue-600 bg-blue-600" : "border-slate-300"
                            }`}
                          >
                            {selected && <span className="h-2 w-2 rounded-full bg-white" />}
                          </span>
                        </span>
                        <span className="mt-1 text-xs text-slate-500">{toneOption.subtitle}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button className="text-sm font-semibold text-slate-500" type="button" onClick={prevStep} disabled={step === 0}>
              Back
            </button>
            <PrimaryButton type="button" onClick={nextStep} loading={saving} disabled={saving}>
              {step === steps.length - 1 ? "Finish & connect accounts" : "Continue"}
            </PrimaryButton>
          </div>

          {submitError && <p className="text-sm font-semibold text-rose-600">{submitError}</p>}
        </Card>
      </div>
    </div>
  );
}

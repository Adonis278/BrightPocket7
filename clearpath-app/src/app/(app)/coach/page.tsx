"use client";

import { useEffect, useState } from "react";
import { Send, Sparkles, Lightbulb } from "lucide-react";
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { Card } from "@/components/ui/card";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Tag } from "@/components/ui/tag";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/context/auth-context";
import type { CoachMessageDoc, InsightDoc } from "@/lib/types";

const quickPrompts = [
  "How did I spend this week?",
  "Where can I cut back?",
  "Am I on track for my goals?",
];

export default function CoachPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<CoachMessageDoc[]>([]);
  const [insights, setInsights] = useState<InsightDoc[]>([]);
  const [input, setInput] = useState("How did I spend this week?");

  useEffect(() => {
    if (!user) return;
    const msgsQuery = query(
      collection(db, "coachingSessions", user.uid, "messages"),
      orderBy("createdAt", "asc"),
    );
    const unsubscribe = onSnapshot(msgsQuery, (snapshot) => {
      setMessages(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<CoachMessageDoc, "id">) })));
    });

    const insightsQuery = query(
      collection(db, "insights"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
    );
    const insightsUnsub = onSnapshot(insightsQuery, (snapshot) => {
      setInsights(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<InsightDoc, "id">) })));
    });

    return () => {
      unsubscribe();
      insightsUnsub();
    };
  }, [user]);

  const appendMessage = async (text: string) => {
    if (!user) return;
    const sessionRef = collection(db, "coachingSessions", user.uid, "messages");
    await addDoc(sessionRef, {
      userId: user.uid,
      role: "user",
      content: text,
      createdAt: serverTimestamp(),
    });
    const insightSnippet = insights[0]?.message ?? "Try allocating a little more toward your top goal this week.";
    await addDoc(sessionRef, {
      userId: user.uid,
      role: "coach",
      content: `Thanks for asking! ${insightSnippet}`,
      createdAt: serverTimestamp(),
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!input.trim()) return;
    await appendMessage(input.trim());
    setInput("");
  };

  if (!user) {
    return <p className="text-sm text-slate-600">Sign in to chat with your coach.</p>;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <p className="text-sm font-medium text-slate-500">Coach chat</p>
            <h2 className="text-2xl font-semibold text-slate-900">Friendly financial check-ins</h2>
          </div>
          <Tag className="bg-blue-50 text-blue-700">
            <Sparkles className="mr-1 h-3 w-3" /> AI
          </Tag>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto py-4">
          {messages.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
              Ask your first question to start the conversation.
            </div>
          )}
          {messages.map((message) => (
            <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-sm rounded-2xl px-4 py-3 text-sm ${message.role === "user" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-800"}`}>
                {message.content}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600"
                onClick={() => appendMessage(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>
          <form className="flex items-center gap-2" onSubmit={handleSubmit}>
            <input
              className="flex-1 rounded-full border border-slate-200 px-4 py-2 text-sm"
              placeholder="Ask me anything about your money habits"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
            <PrimaryButton type="submit">
              <Send className="h-4 w-4" />
            </PrimaryButton>
          </form>
        </div>
      </Card>
      <div className="space-y-6">
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-amber-500" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Insight cards</p>
              <p className="text-xs text-slate-500">Refreshed daily from your real activity.</p>
            </div>
          </div>
          <div className="space-y-4">
            {insights.length === 0 && <p className="text-sm text-slate-500">Insights will appear once transactions roll in.</p>}
            {insights.map((insight) => (
              <div key={insight.id} className="rounded-2xl border border-slate-100 bg-gradient-to-br from-blue-50 via-slate-50 to-emerald-50 p-4">
                <p className="text-sm font-semibold text-slate-900">{insight.title}</p>
                <p className="mt-1 text-sm text-slate-600">{insight.message}</p>
              </div>
            ))}
          </div>
        </Card>
        <Card className="space-y-3">
          <p className="text-sm font-medium text-slate-500">Quick actions</p>
          <div className="grid gap-3 md:grid-cols-2">
            {["Review subscriptions", "Adjust goal plan", "Share wins", "Request report"].map((action) => (
              <button key={action} className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
                {action}
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

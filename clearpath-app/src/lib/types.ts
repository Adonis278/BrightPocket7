import type { Timestamp } from "firebase/firestore";

export interface AccountDoc {
  id: string;
  userId: string;
  name: string;
  type: string;
  provider: string;
  balance: number;
  lastSynced: string | Timestamp | null;
}

export interface GoalDoc {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  monthlyTarget: number;
  status: "New" | "On track" | "Needs attention" | string;
  deadline?: string;
  priority?: string;
  createdAt?: string;
}

export interface TransactionDoc {
  id: string;
  userId: string;
  accountId?: string;
  date: string;
  merchant: string;
  category: string;
  amount: number;
  rawCategory?: string;
  isRecurring?: boolean;
  notes?: string;
}

export interface InsightDoc {
  id: string;
  userId: string;
  title: string;
  message: string;
  tone?: "positive" | "action" | string;
  createdAt?: string;
}

export interface SummaryDoc {
  id: string;
  userId: string;
  spendingThisMonth: number;
  changeVsLastMonth: number;
  goals: Array<{ name: string; progress: number }>;
  categories: Array<{ name: string; amount: number }>;
  bills: Array<{ id: string; name: string; dueDate: string; amount: number }>;
  updatedAt?: string;
}

export interface CoachMessageDoc {
  id: string;
  userId: string;
  role: "user" | "coach";
  content: string;
  createdAt?: string | Date | null;
}

export interface UserProfile {
  id: string;
  displayName?: string;
  email?: string;
  incomeRange?: string;
  confidenceScore?: number;
  goals?: string[];
  timeHorizon?: string;
  habits?: string[];
  tonePreference?: string;
  notificationFrequency?: string;
  createdAt?: string;
  updatedAt?: string;
}

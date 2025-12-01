import type {
  AccountDoc,
  GoalDoc,
  InsightDoc,
  TransactionDoc,
  SummaryDoc,
} from "./types";

export const createSampleAccounts = (userId: string): AccountDoc[] => [
  {
    id: "acc_1",
    userId,
    name: "Community Bank Checking",
    type: "Checking",
    provider: "Plaid",
    balance: 2450.32,
    lastSynced: "2h ago",
  },
  {
    id: "acc_2",
    userId,
    name: "Sunrise Credit Union",
    type: "Savings",
    provider: "Plaid",
    balance: 6800.0,
    lastSynced: "5h ago",
  },
];

export const createSampleGoals = (userId: string): GoalDoc[] => [
  {
    id: "goal_1",
    userId,
    name: "Emergency Fund",
    targetAmount: 5000,
    currentAmount: 1750,
    monthlyTarget: 300,
    status: "On track",
    deadline: "May 2026",
  },
  {
    id: "goal_2",
    userId,
    name: "Pay off Credit Card",
    targetAmount: 3200,
    currentAmount: 850,
    monthlyTarget: 200,
    status: "Needs attention",
    deadline: "Jan 2026",
  },
];

export const createSampleInsights = (userId: string): InsightDoc[] => [
  {
    id: "insight_1",
    userId,
    title: "Food spending down",
    message: "Nice! You spent 20% less on eating out compared to last month.",
    tone: "positive",
  },
  {
    id: "insight_2",
    userId,
    title: "Redirect subscriptions",
    message: "You could redirect $80/month from subscriptions to your emergency fund.",
    tone: "action",
  },
];

export const createSampleTransactions = (userId: string): TransactionDoc[] => [
  {
    id: "txn_1",
    userId,
    date: "2025-11-05",
    merchant: "Fresh Market",
    category: "Groceries",
    amount: -82.34,
  },
  {
    id: "txn_2",
    userId,
    date: "2025-11-04",
    merchant: "City Utilities",
    category: "Bills",
    amount: -120.11,
  },
  {
    id: "txn_3",
    userId,
    date: "2025-11-02",
    merchant: "Community Credit Union",
    category: "Income",
    amount: 1450.0,
  },
  {
    id: "txn_4",
    userId,
    date: "2025-11-01",
    merchant: "Metro Transit",
    category: "Transport",
    amount: -45.0,
  },
];

export const createSampleSummary = (userId: string): SummaryDoc => ({
  id: `${userId}-summary`,
  userId,
  spendingThisMonth: 1245,
  changeVsLastMonth: 8,
  goals: [
    { name: "Emergency Fund", progress: 35 },
    { name: "Pay off Credit Card", progress: 12 },
    { name: "Travel fund", progress: 54 },
  ],
  categories: [
    { name: "Housing", amount: 820 },
    { name: "Food", amount: 260 },
    { name: "Transport", amount: 110 },
    { name: "Wellness", amount: 55 },
  ],
  bills: [
    { id: "bill_1", name: "Rent", dueDate: "Nov 30", amount: 950 },
    { id: "bill_2", name: "Phone", dueDate: "Nov 18", amount: 65 },
  ],
});

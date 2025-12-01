import { doc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import {
  createSampleAccounts,
  createSampleGoals,
  createSampleInsights,
  createSampleSummary,
  createSampleTransactions,
} from "@/lib/sample-data";

export async function seedDemoData(userId: string) {
  const batch = writeBatch(db);

  const accounts = createSampleAccounts(userId);
  accounts.forEach((account) => {
    batch.set(doc(db, "accounts", `${userId}_${account.id}`), {
      ...account,
      id: `${userId}_${account.id}`,
    });
  });

  const goals = createSampleGoals(userId);
  goals.forEach((goal) => {
    batch.set(doc(db, "goals", `${userId}_${goal.id}`), {
      ...goal,
      id: `${userId}_${goal.id}`,
    });
  });

  const transactions = createSampleTransactions(userId);
  transactions.forEach((txn) => {
    batch.set(doc(db, "transactions", `${userId}_${txn.id}`), {
      ...txn,
      id: `${userId}_${txn.id}`,
    });
  });

  const insights = createSampleInsights(userId);
  insights.forEach((insight) => {
    batch.set(doc(db, "insights", `${userId}_${insight.id}`), {
      ...insight,
      id: `${userId}_${insight.id}`,
    });
  });

  const summary = createSampleSummary(userId);
  batch.set(doc(db, "summaries", userId), summary);

  await batch.commit();
}

"use client";

import { useMemo, useState, useEffect } from "react";
import { format } from "date-fns";
import { Calendar, Filter, Search } from "lucide-react";
import {
  collection,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  updateDoc,
  doc,
} from "firebase/firestore";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/context/auth-context";
import type { TransactionDoc } from "@/lib/types";
import { PrimaryButton } from "@/components/ui/primary-button";

const defaultCategories = ["All", "Housing", "Food", "Transport", "Income", "Bills", "Wellness", "Joy"];

export default function TransactionsPage() {
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [transactions, setTransactions] = useState<TransactionDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ merchant: "", amount: "", category: "Food", date: new Date().toISOString().slice(0, 10) });

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "transactions"),
      where("userId", "==", user.uid),
      orderBy("date", "desc"),
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<TransactionDoc, "id">) }));
      setTransactions(docs);
      setLoading(false);
    });
    return unsubscribe;
  }, [user]);

  const categories = useMemo(() => {
    const set = new Set(defaultCategories);
    transactions.forEach((txn) => set.add(txn.category));
    return Array.from(set);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((txn) => {
      const matchesCategory = selectedCategory === "All" || txn.category === selectedCategory;
      const matchesSearch =
        txn.merchant.toLowerCase().includes(search.toLowerCase()) ||
        txn.category.toLowerCase().includes(search.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [transactions, selectedCategory, search]);

  const handleCategoryUpdate = async (txnId: string, nextCategory: string) => {
    await updateDoc(doc(db, "transactions", txnId), { category: nextCategory });
  };

  const handleAddTransaction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    const amountValue = Number(form.amount);
    if (!form.merchant || Number.isNaN(amountValue)) return;
    await addDoc(collection(db, "transactions"), {
      userId: user.uid,
      merchant: form.merchant,
      amount: amountValue,
      category: form.category,
      date: form.date,
      createdAt: new Date().toISOString(),
    });
    setForm({ merchant: "", amount: "", category: form.category, date: form.date });
  };

  if (!user) {
    return <p className="text-sm text-slate-600">Sign in to see your transactions.</p>;
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1 text-sm font-medium text-slate-600">
            <Calendar className="h-4 w-4" />
            This month
          </button>
          <button className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1 text-sm font-medium text-slate-600">
            <Filter className="h-4 w-4" />
            Accounts
          </button>
          <div className="flex flex-1 items-center gap-2 rounded-full border border-slate-200 px-3 py-1">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              className="w-full bg-transparent text-sm outline-none"
              placeholder="Search merchant or category"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`rounded-full px-3 py-1 text-sm font-medium transition ${selectedCategory === category ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}
            >
              {category}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card className="overflow-hidden">
            <div className="grid grid-cols-4 bg-slate-50 px-6 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Date</span>
              <span>Merchant</span>
              <span>Category</span>
              <span className="text-right">Amount</span>
            </div>
            <div className="divide-y divide-slate-100">
              {loading && <p className="px-6 py-4 text-sm text-slate-500">Loading...</p>}
              {!loading && filteredTransactions.length === 0 && (
                <p className="px-6 py-4 text-sm text-slate-500">No transactions match this filter.</p>
              )}
              {filteredTransactions.map((txn) => (
                <div key={txn.id} className="grid grid-cols-4 items-center px-6 py-4 text-sm">
                  <span className="text-slate-500">{format(new Date(txn.date), "MMM d")}</span>
                  <span className="font-medium text-slate-900">{txn.merchant}</span>
                  <select
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
                    value={txn.category}
                    onChange={(event) => handleCategoryUpdate(txn.id, event.target.value)}
                  >
                    {categories.filter((category) => category !== "All").map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                  <span className={`${txn.amount >= 0 ? "text-emerald-600" : "text-rose-600"} text-right font-semibold`}>
                    {txn.amount >= 0 ? "+" : "-"}
                    {formatCurrency(Math.abs(txn.amount))}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <Card className="space-y-4">
          <div>
            <p className="text-sm font-medium text-slate-500">Quick add</p>
            <h3 className="text-xl font-semibold text-slate-900">Log a transaction</h3>
          </div>
          <form className="space-y-3" onSubmit={handleAddTransaction}>
            <div>
              <label className="text-xs font-semibold text-slate-500">Merchant</label>
              <input
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                value={form.merchant}
                onChange={(event) => setForm((prev) => ({ ...prev, merchant: event.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-500">Amount</label>
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  value={form.amount}
                  onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">Date</label>
                <input
                  type="date"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  value={form.date}
                  onChange={(event) => setForm((prev) => ({ ...prev, date: event.target.value }))}
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500">Category</label>
              <select
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                value={form.category}
                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
              >
                {categories.filter((category) => category !== "All").map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
            <PrimaryButton className="w-full" type="submit">
              Add transaction
            </PrimaryButton>
          </form>
        </Card>
      </div>
    </div>
  );
}

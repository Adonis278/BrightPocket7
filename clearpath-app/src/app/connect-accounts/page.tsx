"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Link as LinkIcon, Trash2, UploadCloud } from "lucide-react";
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, where, Timestamp } from "firebase/firestore";
import { usePlaidLink, type PlaidLinkOnSuccessMetadata, type PlaidLinkOnExit } from "react-plaid-link";
import { Card } from "@/components/ui/card";
import { PrimaryButton } from "@/components/ui/primary-button";
import { formatCurrency } from "@/lib/utils";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/context/auth-context";
import type { AccountDoc } from "@/lib/types";

type ConnectMode = "link" | "upload";

type ParsedStatementTransaction = {
  id: string;
  date: Date;
  merchant: string;
  amount: number;
  category?: string;
};

type StatementAnalysis = {
  totalSpent: number;
  totalDeposits: number;
  transactionsCount: number;
  averageDailySpend: number;
  dateRange: { start: string; end: string };
  topCategory?: string;
};

const categoryKeywords: Record<string, string[]> = {
  groceries: ["grocery", "supermarket", "whole foods", "trader joe", "kroger", "aldi"],
  dining: ["cafe", "restaurant", "coffee", "starbucks", "chipotle", "grill"],
  transport: ["uber", "lyft", "shell", "chevron", "exxon", "gas"],
  housing: ["rent", "mortgage", "landlord"],
  utilities: ["utility", "power", "electric", "water", "comcast", "verizon"],
  income: ["payroll", "salary", "deposit", "payment", "paycheck"],
};

const normalizeCurrency = (value?: string) => {
  if (!value) return NaN;
  return Number(value.replace(/[^0-9.-]+/g, ""));
};

const detectCategory = (merchant: string, fallback?: string) => {
  const lower = merchant.toLowerCase();
  for (const [category, keywords] of Object.entries(categoryKeywords)) {
    if (keywords.some((keyword) => lower.includes(keyword))) {
      return category;
    }
  }
  return fallback ?? "general";
};

const preferredHeader = (headers: string[], candidates: string[]) => {
  return candidates.map((candidate) => candidate.toLowerCase()).find((candidate) => headers.includes(candidate));
};

const parseCsvTransactions = (text: string): ParsedStatementTransaction[] => {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0]
    .split(",")
    .map((header) => header.trim().toLowerCase());

  const dateHeader = preferredHeader(headers, ["date", "transaction date", "posted date"]);
  const descriptionHeader = preferredHeader(headers, ["description", "merchant", "details", "memo"]);
  const amountHeader = preferredHeader(headers, ["amount", "transaction amount", "value"]);
  const debitHeader = preferredHeader(headers, ["debit"]);
  const creditHeader = preferredHeader(headers, ["credit"]);
  const categoryHeader = preferredHeader(headers, ["category", "type"]);

  const transactions: ParsedStatementTransaction[] = [];

  for (let index = 1; index < lines.length; index += 1) {
    const cells = lines[index].split(",");
    if (cells.length === 0 || lines[index].startsWith("#")) continue;

    const lookup = (header?: string) => {
      if (!header) return "";
      const headerIndex = headers.indexOf(header);
      return headerIndex >= 0 ? (cells[headerIndex]?.trim() ?? "") : "";
    };

    const dateValue = lookup(dateHeader);
    const descriptionValue = lookup(descriptionHeader) || `Transaction ${index}`;
    const amountValue = lookup(amountHeader);
    const debitValue = lookup(debitHeader);
    const creditValue = lookup(creditHeader);
    const rawCategory = lookup(categoryHeader);

    let amount = normalizeCurrency(amountValue);
    if (Number.isNaN(amount)) {
      const debit = normalizeCurrency(debitValue);
      const credit = normalizeCurrency(creditValue);
      if (!Number.isNaN(debit)) amount = -Math.abs(debit);
      else if (!Number.isNaN(credit)) amount = Math.abs(credit);
    }

    const parsedDate = dateValue ? new Date(dateValue) : new Date();
    if (Number.isNaN(amount) || Number.isNaN(parsedDate.getTime())) {
      continue;
    }

    transactions.push({
      id: crypto.randomUUID?.() ?? `${Date.now()}-${index}`,
      date: parsedDate,
      merchant: descriptionValue,
      amount,
      category: detectCategory(descriptionValue, rawCategory || undefined),
    });
  }

  return transactions;
};

const analyzeTransactions = (transactions: ParsedStatementTransaction[]): StatementAnalysis => {
  if (transactions.length === 0) {
    return {
      totalSpent: 0,
      totalDeposits: 0,
      transactionsCount: 0,
      averageDailySpend: 0,
      dateRange: { start: "-", end: "-" },
    };
  }

  const sorted = [...transactions].sort((a, b) => a.date.getTime() - b.date.getTime());
  const totalSpent = transactions.filter((tx) => tx.amount < 0).reduce((sum, tx) => sum + tx.amount, 0);
  const totalDeposits = transactions.filter((tx) => tx.amount > 0).reduce((sum, tx) => sum + tx.amount, 0);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const daysSpan = Math.max(1, Math.ceil((last.date.getTime() - first.date.getTime()) / (1000 * 60 * 60 * 24)));
  const averageDailySpend = Math.abs(totalSpent) / daysSpan;
  const categoryCounts = transactions.reduce<Record<string, number>>((acc, tx) => {
    const key = tx.category ?? "general";
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const topCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const formatter = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

  return {
    totalSpent,
    totalDeposits,
    transactionsCount: transactions.length,
    averageDailySpend,
    dateRange: { start: formatter.format(first.date), end: formatter.format(last.date) },
    topCategory,
  };
};

interface LinkTokenResponse {
  link_token: string;
}

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: string }).message);
  }
  return "Something went wrong. Please try again.";
};

export default function ConnectAccountsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<AccountDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [linkTokenLoading, setLinkTokenLoading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [mode, setMode] = useState<ConnectMode>("link");
  const [statementRows, setStatementRows] = useState<ParsedStatementTransaction[]>([]);
  const [statementName, setStatementName] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<StatementAnalysis | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savingStatement, setSavingStatement] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const formatter = useMemo(() => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }), []);

  const resetUploadState = () => {
    setStatementRows([]);
    setStatementName(null);
    setAnalysis(null);
    setUploadError(null);
  };

  const handleModeChange = (nextMode: ConnectMode) => {
    setMode(nextMode);
    if (nextMode === "link") {
      resetUploadState();
      setUploadSuccess(null);
    } else {
      setUploadSuccess(null);
    }
  };

  const handleStatementUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const fileName = file.name.toLowerCase();
    const isPdf = fileName.endsWith(".pdf");
    const isCsv = fileName.endsWith(".csv");

    if (!isPdf && !isCsv) {
      setUploadError("Please upload a CSV or PDF export from your bank portal.");
      event.target.value = "";
      return;
    }

    setUploadError(null);

    // Handle PDF uploads via API
    if (isPdf) {
      try {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch("/api/statements/parse-pdf", {
          method: "POST",
          body: formData,
        });

        const result = (await response.json()) as {
          transactions?: Array<{
            id: string;
            date: string;
            merchant: string;
            amount: number;
            category?: string;
          }>;
          error?: string;
        };

        if (!response.ok || !result.transactions || result.transactions.length === 0) {
          setUploadError(result.error ?? "We couldn't find any transactions in that PDF.");
          setStatementRows([]);
          setAnalysis(null);
          return;
        }

        // Convert API response to component format
        const parsed: ParsedStatementTransaction[] = result.transactions.map((tx) => ({
          id: tx.id,
          date: new Date(tx.date),
          merchant: tx.merchant,
          amount: tx.amount,
          category: tx.category,
        }));

        setStatementRows(parsed);
        setStatementName(file.name);
        setAnalysis(analyzeTransactions(parsed));
        setUploadSuccess(null);
      } catch (error) {
        console.error("Failed to parse PDF statement", error);
        setUploadError("We couldn't process that PDF. Please try again.");
      }
      return;
    }

    // Handle CSV uploads (original logic)
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result);
        const parsed = parseCsvTransactions(text);
        if (parsed.length === 0) {
          setUploadError("We couldn't find any transactions in that file.");
          setStatementRows([]);
          setAnalysis(null);
          return;
        }
        setStatementRows(parsed);
        setStatementName(file.name);
        setAnalysis(analyzeTransactions(parsed));
        setUploadError(null);
        setUploadSuccess(null);
      } catch (error) {
        console.error("Failed to parse statement", error);
        setUploadError("We couldn't read that file. Please double-check the format.");
      }
    };
    reader.onerror = () => {
      setUploadError("We couldn't read that file. Please try again.");
    };
    reader.readAsText(file);
  };

  const saveStatementToFirestore = useCallback(async () => {
    if (!user) {
      router.push("/auth/login");
      return;
    }
    if (statementRows.length === 0) {
      setUploadError("Upload a statement before saving.");
      return;
    }

    setSavingStatement(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      const txCollection = collection(db, "transactions");
      const saveOps = statementRows.map((row) =>
        addDoc(txCollection, {
          userId: user.uid,
          merchant: row.merchant,
          amount: row.amount,
          date: row.date.toISOString().slice(0, 10),
          category: row.category,
          source: "statement-upload",
          createdAt: Timestamp.now(),
        }),
      );

      await Promise.all(saveOps);

      await addDoc(collection(db, "statements"), {
        userId: user.uid,
        name: statementName ?? `Statement ${new Date().toLocaleDateString()}`,
        transactions: statementRows.length,
        uploadedAt: Timestamp.now(),
        analysis,
      });

      setUploadSuccess("Statement imported! Head to the dashboard for fresh insights.");
      resetUploadState();
    } catch (error) {
      console.error("Failed to save statement", error);
      setUploadError(getErrorMessage(error));
    } finally {
      setSavingStatement(false);
    }
  }, [analysis, router, statementName, statementRows, user]);

  useEffect(() => {
    if (!user) {
      setAccounts([]);
      setLoading(false);
      setLinkToken(null);
      return;
    }

    const q = query(collection(db, "accounts"), where("userId", "==", user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAccounts(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<AccountDoc, "id">) })));
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const fetchLinkToken = useCallback(async () => {
    if (!user) {
      setLinkToken(null);
      return;
    }
    setLinkError(null);
    setLinkTokenLoading(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/plaid/create-link-token", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = (await response.json()) as { error?: string } & Partial<LinkTokenResponse>;
      if (!response.ok || !data.link_token) {
        throw new Error(data.error ?? "Could not start Plaid Link.");
      }
      setLinkToken(data.link_token);
    } catch (error) {
      setLinkError(getErrorMessage(error));
    } finally {
      setLinkTokenLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    fetchLinkToken();
  }, [user, fetchLinkToken]);

  const exchangePublicToken = useCallback(
    async (publicToken: string, metadata: PlaidLinkOnSuccessMetadata) => {
      if (!user) {
        throw new Error("You must be signed in to connect accounts.");
      }

      const idToken = await user.getIdToken();
      const response = await fetch("/api/plaid/exchange-public-token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          publicToken,
          institutionId: metadata.institution?.institution_id,
          institutionName: metadata.institution?.name,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "We couldn't finish connecting that institution.");
      }
    },
    [user],
  );

  const plaidConfig = useMemo(
    () => ({
      token: linkToken,
      onSuccess: async (publicToken: string, metadata: PlaidLinkOnSuccessMetadata) => {
        setConnecting(true);
        try {
          setLinkError(null);
          await exchangePublicToken(publicToken, metadata);
          await fetchLinkToken();
        } catch (error) {
          setLinkError(getErrorMessage(error));
        } finally {
          setConnecting(false);
        }
      },
      onExit: (error: Parameters<PlaidLinkOnExit>[0]) => {
        if (error) {
          setLinkError(error.display_message ?? error.error_message ?? "Plaid Link exited early.");
        }
      },
    }),
    [exchangePublicToken, fetchLinkToken, linkToken],
  );

  const { open, ready, error: plaidError } = usePlaidLink(plaidConfig);

  useEffect(() => {
    if (plaidError) {
      setLinkError(plaidError.message ?? "Plaid Link failed to load.");
    }
  }, [plaidError]);

  const handleConnect = async () => {
    if (!user) {
      router.push("/auth/login");
      return;
    }

    if (!ready || !linkToken) {
      if (!linkTokenLoading) {
        fetchLinkToken();
      }
      setLinkError("Plaid is still loading. Please try again in a moment.");
      return;
    }

    setLinkError(null);
    open();
  };

  const handleDisconnect = async (accountId: string) => {
    await deleteDoc(doc(db, "accounts", accountId));
  };

  const lastSyncedLabel = (value: AccountDoc["lastSynced"]) => {
    if (!value) return "Just synced";
    if (value instanceof Timestamp) {
      return value.toDate().toLocaleString();
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value.toString();
    return date.toLocaleString();
  };

  const hasAccounts = accounts.length > 0;
  const heroCtaDisabled = connecting || loading || linkTokenLoading || !linkToken || !ready;

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10">
        <div className="mx-auto max-w-2xl space-y-6">
          <Card className="space-y-4 text-center">
            <h2 className="text-2xl font-semibold text-slate-900">Sign in to connect accounts</h2>
            <p className="text-sm text-slate-600">
              You need an account before we can link your institutions securely.
            </p>
            <PrimaryButton onClick={() => router.push("/auth/login")}>Go to sign in</PrimaryButton>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-3xl bg-gradient-to-br from-blue-50 via-slate-50 to-emerald-50 p-10">
          <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Secure setup</p>
          <h1 className="mt-2 text-4xl font-semibold text-slate-900">Connect your accounts</h1>
          <p className="mt-3 max-w-2xl text-base text-slate-600">
            We partner with Plaid to connect your institutions. BrightPocket never sees or stores your credentials. Everything is encrypted and read-only.
          </p>
          <div className="mt-6 flex flex-wrap gap-4 text-sm">
            {["Bank-level encryption", "Read-only access", "Easy disconnect"].map((item) => (
              <span key={item} className="rounded-full bg-white px-4 py-2 text-slate-700">
                <ShieldCheck className="mr-2 inline h-4 w-4 text-emerald-500" />
                {item}
              </span>
            ))}
          </div>
        </div>
        <Card className="space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                {mode === "link" ? "3 simple steps" : "Secure CSV uploads"}
              </p>
              <h2 className="text-2xl font-semibold text-slate-900">
                {mode === "link" ? "Connect in under a minute" : "Upload statements for instant insights"}
              </h2>
            </div>
            <div className="inline-flex rounded-full bg-slate-100 p-1 text-xs font-semibold text-slate-500">
              <button
                type="button"
                onClick={() => handleModeChange("link")}
                className={`rounded-full px-4 py-2 transition ${mode === "link" ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}
              >
                Connect automatically
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("upload")}
                className={`rounded-full px-4 py-2 transition ${mode === "upload" ? "bg-white text-slate-900 shadow" : "text-slate-500"}`}
              >
                Upload statements
              </button>
            </div>
          </div>

          {mode === "link" ? (
            <>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <p className="text-sm text-slate-600">
                  Launch Plaid Link, choose your institution, and well sync balances + transactions automatically.
                </p>
                <PrimaryButton onClick={handleConnect} loading={connecting || linkTokenLoading} disabled={heroCtaDisabled}>
                  <LinkIcon className="mr-2 h-4 w-4" /> Connect an account
                </PrimaryButton>
              </div>
              {linkError && (
                <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-600">
                  {linkError}
                </div>
              )}
              <ol className="space-y-3 text-sm text-slate-600">
                <li className="rounded-2xl bg-slate-50 p-4"><strong>1.</strong> Choose your bank or credit union.</li>
                <li className="rounded-2xl bg-slate-50 p-4"><strong>2.</strong> Sign in securely through Plaid Link.</li>
                <li className="rounded-2xl bg-slate-50 p-4"><strong>3.</strong> We sync transactions and show insights.</li>
              </ol>
            </>
          ) : (
            <>
              <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-6 py-8 text-center">
                <UploadCloud className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-3 text-base font-semibold text-slate-900">Upload CSV or PDF statements</p>
                <p className="mt-1 text-sm text-slate-600">
                  Export a statement from your bank portal. We&apos;ll detect deposits, spending, and categories automatically.
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <label
                    htmlFor="statement-upload"
                    className="cursor-pointer rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-blue-700"
                  >
                    Choose CSV or PDF
                  </label>
                  <input id="statement-upload" type="file" accept=".csv,.pdf,text/csv,application/pdf" className="hidden" onChange={handleStatementUpload} />
                  <button
                    type="button"
                    onClick={() => {
                      resetUploadState();
                      setUploadSuccess(null);
                    }}
                    className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:border-slate-300"
                  >
                    Clear selection
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">Supported formats: CSV, PDF • Expected columns: Date, Description, Amount (or Debit / Credit).</p>
              </div>

              {statementName && (
                <p className="text-sm text-slate-600">
                  Loaded <span className="font-semibold text-slate-900">{statementName}</span> with {statementRows.length} transactions.
                </p>
              )}

              {analysis && (
                <div className="grid gap-3 rounded-2xl border border-slate-100 p-4 text-sm text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400">Total spent</p>
                    <p className="text-lg font-semibold text-rose-600">{formatCurrency(Math.abs(analysis.totalSpent))}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400">Deposits</p>
                    <p className="text-lg font-semibold text-emerald-600">{formatCurrency(analysis.totalDeposits)}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400">Average daily spend</p>
                    <p className="text-lg font-semibold text-slate-900">{formatCurrency(analysis.averageDailySpend)}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400">Date range</p>
                    <p className="text-lg font-semibold text-slate-900">{analysis.dateRange.start} → {analysis.dateRange.end}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-slate-400">Transactions</p>
                    <p className="text-lg font-semibold text-slate-900">{analysis.transactionsCount}</p>
                  </div>
                  {analysis.topCategory && (
                    <div>
                      <p className="text-xs uppercase tracking-wide text-slate-400">Most active category</p>
                      <p className="text-lg font-semibold text-slate-900">{analysis.topCategory}</p>
                    </div>
                  )}
                </div>
              )}

              {statementRows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-600">Preview ({statementRows.length} transactions)</p>
                  <div className="max-h-64 overflow-auto rounded-2xl border border-slate-100">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-2">Date</th>
                          <th className="px-4 py-2">Merchant</th>
                          <th className="px-4 py-2">Category</th>
                          <th className="px-4 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statementRows.slice(0, 25).map((row) => (
                          <tr key={row.id} className="border-t border-slate-100">
                            <td className="px-4 py-2 text-slate-600">{formatter.format(row.date)}</td>
                            <td className="px-4 py-2 text-slate-900">{row.merchant}</td>
                            <td className="px-4 py-2 capitalize text-slate-600">{row.category}</td>
                            <td className={`px-4 py-2 text-right font-semibold ${row.amount < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                              {row.amount < 0 ? "-" : "+"}
                              {formatCurrency(Math.abs(row.amount))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-slate-500">Only the first 25 rows are shown here. All rows will be saved.</p>
                </div>
              )}

              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-end">
                <button
                  type="button"
                  disabled={!statementRows.length || savingStatement}
                  onClick={() => {
                    resetUploadState();
                    setUploadSuccess(null);
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Reset draft
                </button>
                <PrimaryButton
                  type="button"
                  onClick={saveStatementToFirestore}
                  loading={savingStatement}
                  disabled={!statementRows.length || savingStatement}
                >
                  Save & sync to dashboard
                </PrimaryButton>
              </div>

              {uploadError && (
                <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-600">
                  {uploadError}
                </div>
              )}
              {uploadSuccess && (
                <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                  {uploadSuccess}
                </div>
              )}
            </>
          )}
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-500">Connected accounts</p>
            {loading ? (
              <div className="space-y-3">
                {[0, 1].map((key) => (
                  <div key={key} className="h-20 animate-pulse rounded-2xl bg-slate-100" />
                ))}
              </div>
            ) : hasAccounts ? (
              <div className="space-y-3">
                {accounts.map((account) => (
                  <div key={account.id} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{account.name}</p>
                      <p className="text-xs text-slate-500">
                        {account.type} • Last synced {lastSyncedLabel(account.lastSynced)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-900">{formatCurrency(account.balance)}</p>
                      <p className="text-xs text-slate-500">{account.provider}</p>
                    </div>
                    <button
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-500 hover:border-rose-200 hover:text-rose-600"
                      onClick={() => handleDisconnect(account.id)}
                    >
                      <Trash2 className="h-3 w-3" /> Disconnect
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600">No accounts yet. Connect one to see your dashboard.</p>
            )}
          </div>
          {hasAccounts && (
            <PrimaryButton className="w-full" onClick={() => router.push("/dashboard")}>
              Go to my dashboard
            </PrimaryButton>
          )}
        </Card>
      </div>
    </div>
  );
}

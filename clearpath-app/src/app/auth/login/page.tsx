"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { Card } from "@/components/ui/card";
import { PrimaryButton } from "@/components/ui/primary-button";
import { auth, googleProvider } from "@/lib/firebase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
  setError(null);
  setInfo(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      router.push("/dashboard");
    } catch (err) {
      console.error(err);
      setError("We couldn't sign you in. Double-check your details.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      setLoading(true);
      await signInWithPopup(auth, googleProvider);
      router.push("/dashboard");
    } catch (err) {
      console.error(err);
      setError("Google sign-in failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!email) {
      setError("Please enter your email first.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await sendPasswordResetEmail(auth, email);
      setInfo("Password reset link sent. Check your inbox.");
    } catch (err) {
      console.error(err);
      setError("We couldn't send the reset email just yet.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Welcome back</p>
        <h1 className="text-3xl font-semibold text-slate-900">Let’s check in on your goals</h1>
        <p className="text-sm text-slate-500">We keep everything judgment-free.</p>
      </div>
      <form className="space-y-4" onSubmit={handleLogin}>
        <div>
          <label className="text-sm font-medium text-slate-600">Email</label>
          <input
            type="email"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            placeholder="you@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-slate-600">Password</label>
            <button type="button" className="text-xs font-semibold text-blue-600" onClick={handleReset}>
              Forgot password?
            </button>
          </div>
          <input
            type="password"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
  {error ? <p className="text-sm text-rose-500">{error}</p> : null}
  {info ? <p className="text-sm text-emerald-600">{info}</p> : null}
        <PrimaryButton className="w-full" loading={loading} type="submit">
          Sign in
        </PrimaryButton>
      </form>
      <div className="space-y-4">
        <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          or continue with
          <span className="h-px flex-1 bg-slate-200" />
        </div>
        <button className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700" onClick={handleGoogle}>
          Google
        </button>
      </div>
      <p className="text-center text-sm text-slate-600">
        New here? <Link href="/auth/signup" className="font-semibold text-blue-600">Create an account</Link>
      </p>
    </Card>
  );
}

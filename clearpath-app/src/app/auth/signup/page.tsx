"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createUserWithEmailAndPassword, updateProfile, signInWithPopup } from "firebase/auth";
import { Card } from "@/components/ui/card";
import { PrimaryButton } from "@/components/ui/primary-button";
import { auth, googleProvider } from "@/lib/firebase/client";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSignup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords need to match.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const credentials = await createUserWithEmailAndPassword(auth, email, password);
      if (name) {
        await updateProfile(credentials.user, { displayName: name });
      }
      router.push("/onboarding");
    } catch (err) {
      console.error(err);
      setError("We couldn't create your account. Try a different email.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      setLoading(true);
      await signInWithPopup(auth, googleProvider);
      router.push("/onboarding");
    } catch (err) {
      console.error(err);
      setError("Google sign-up failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Join BrightPocket</p>
        <h1 className="text-3xl font-semibold text-slate-900">Understand your money. Build better habits.</h1>
        <p className="text-sm text-slate-500">Friendly, human insights powered by AI.</p>
      </div>
      <form className="space-y-4" onSubmit={handleSignup}>
        <div>
          <label className="text-sm font-medium text-slate-600">Full name</label>
          <input
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            placeholder="Jamie Rivera"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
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
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-slate-600">Password</label>
            <input
              type="password"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600">Confirm password</label>
            <input
              type="password"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </div>
        </div>
        {error ? <p className="text-sm text-rose-500">{error}</p> : null}
        <PrimaryButton className="w-full" loading={loading} type="submit">
          Create account
        </PrimaryButton>
      </form>
      <div className="space-y-4">
        <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          or
          <span className="h-px flex-1 bg-slate-200" />
        </div>
        <button className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700" onClick={handleGoogle}>
          Continue with Google
        </button>
      </div>
      <p className="text-center text-sm text-slate-600">
        Already have an account? <Link href="/auth/login" className="font-semibold text-blue-600">Sign in</Link>
      </p>
    </Card>
  );
}

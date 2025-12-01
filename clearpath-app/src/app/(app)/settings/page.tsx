"use client";

import { useEffect, useState } from "react";
import { Bell, Shield, User, Trash2 } from "lucide-react";
import { collection, deleteDoc, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { updateProfile } from "firebase/auth";
import { Card } from "@/components/ui/card";
import { PrimaryButton } from "@/components/ui/primary-button";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/context/auth-context";
import type { AccountDoc, UserProfile } from "@/lib/types";

export default function SettingsPage() {
  const { user } = useAuth();
  const [profileForm, setProfileForm] = useState({
    displayName: "",
    tonePreference: "gentle",
    notificationsEnabled: true,
  });
  const [profileLoading, setProfileLoading] = useState(true);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [accounts, setAccounts] = useState<AccountDoc[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setProfileLoading(false);
      setAccountsLoading(false);
      return;
    }

    const userRef = doc(db, "users", user.uid);
    const unsubscribeProfile = onSnapshot(userRef, (snapshot) => {
      const data = snapshot.data() as UserProfile | undefined;
      setProfileForm((prev) => ({
        ...prev,
        displayName: data?.displayName ?? user.displayName ?? "",
        tonePreference: data?.tonePreference ?? "gentle",
        notificationsEnabled: data?.notificationFrequency !== "off",
      }));
      setProfileLoading(false);
    });

    const accountsRef = query(collection(db, "accounts"), where("userId", "==", user.uid));
    const unsubscribeAccounts = onSnapshot(accountsRef, (snapshot) => {
      setAccounts(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<AccountDoc, "id">) })));
      setAccountsLoading(false);
    });

    return () => {
      unsubscribeProfile();
      unsubscribeAccounts();
    };
  }, [user]);

  if (!user) {
    return (
      <Card className="text-center">
        <p className="text-sm text-slate-600">Sign in to manage your settings.</p>
      </Card>
    );
  }

  const handleProfileSave = async () => {
    if (!user) return;
    setProfileSaving(true);
    try {
      await setDoc(
        doc(db, "users", user.uid),
        {
          displayName: profileForm.displayName,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
      if (user && profileForm.displayName && user.displayName !== profileForm.displayName) {
        await updateProfile(user, { displayName: profileForm.displayName });
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePreferencesSave = async () => {
    if (!user) return;
    setPrefsSaving(true);
    try {
      await setDoc(
        doc(db, "users", user.uid),
        {
          tonePreference: profileForm.tonePreference,
          notificationFrequency: profileForm.notificationsEnabled ? "weekly" : "off",
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      );
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    await deleteDoc(doc(db, "accounts", accountId));
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <User className="h-5 w-5 text-blue-500" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Profile</p>
            <p className="text-xs text-slate-500">Update your info anytime.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-slate-600">Name</label>
            <input
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={profileForm.displayName}
              disabled={profileLoading}
              onChange={(event) => setProfileForm((prev) => ({ ...prev, displayName: event.target.value }))}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600">Email</label>
            <input
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={user.email ?? ""}
              disabled
            />
          </div>
        </div>
        <PrimaryButton className="self-start" onClick={handleProfileSave} loading={profileSaving || profileLoading}>
          Save profile
        </PrimaryButton>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <Bell className="h-5 w-5 text-emerald-500" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Preferences</p>
            <p className="text-xs text-slate-500">Customize tone & reminders.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-slate-600">Coach tone</label>
            <select
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={profileForm.tonePreference}
              disabled={profileLoading}
              onChange={(event) => setProfileForm((prev) => ({ ...prev, tonePreference: event.target.value }))}
            >
              <option value="gentle">Gentle encouragement</option>
              <option value="direct">Direct & motivating</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600">Notifications</label>
            <div className="mt-1 flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
              <input
                type="checkbox"
                checked={profileForm.notificationsEnabled}
                disabled={profileLoading}
                onChange={(event) => setProfileForm((prev) => ({ ...prev, notificationsEnabled: event.target.checked }))}
              />
              <span className="text-sm text-slate-600">Weekly summary + alerts</span>
            </div>
          </div>
        </div>
        <PrimaryButton className="self-start" onClick={handlePreferencesSave} loading={prefsSaving || profileLoading}>
          Save preferences
        </PrimaryButton>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5 text-slate-600" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Security</p>
            <p className="text-xs text-slate-500">Connected accounts & privacy.</p>
          </div>
        </div>
        <div className="space-y-3">
          {accountsLoading ? (
            <div className="space-y-3">
              {[0, 1].map((key) => (
                <div key={key} className="h-16 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : accounts.length === 0 ? (
            <p className="text-sm text-slate-600">No connected accounts yet.</p>
          ) : (
            accounts.map((account) => (
              <div key={account.id} className="flex items-center justify-between rounded-2xl border border-slate-100 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{account.name}</p>
                  <p className="text-xs text-slate-500">{account.type}</p>
                </div>
                <button
                  className="inline-flex items-center gap-1 text-sm font-semibold text-rose-600"
                  onClick={() => handleDisconnect(account.id)}
                >
                  <Trash2 className="h-4 w-4" /> Disconnect
                </button>
              </div>
            ))
          )}
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <button className="rounded-xl border border-slate-200 px-4 py-2 text-slate-600">Download my data</button>
          <button className="rounded-xl border border-rose-200 px-4 py-2 text-rose-600">Delete account & data</button>
        </div>
      </Card>
    </div>
  );
}

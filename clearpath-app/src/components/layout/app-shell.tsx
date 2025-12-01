"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Home, Receipt, Target, MessageCircle, Settings, LogOut, Menu, X, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/auth-context";
import { PrimaryButton } from "../ui/primary-button";

const navItems = [
  { label: "Dashboard", href: "/dashboard", icon: Home },
  { label: "Connect accounts", href: "/connect-accounts", icon: Link2 },
  { label: "Transactions", href: "/transactions", icon: Receipt },
  { label: "Goals", href: "/goals", icon: Target },
  { label: "Coach", href: "/coach", icon: MessageCircle },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-72 border-r border-slate-100 bg-white px-6 py-8 shadow-lg transition-transform md:static md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              BrightPocket
            </p>
            <p className="text-lg font-semibold text-slate-900">Finance</p>
          </div>
          <button className="md:hidden" onClick={() => setOpen(false)}>
            <X className="h-5 w-5 text-slate-500" />
          </button>
        </div>
        <div className="mt-10 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition",
                  active && "bg-blue-50 text-blue-700",
                )}
                onClick={() => setOpen(false)}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </div>
        <div className="mt-auto rounded-2xl bg-gradient-to-br from-blue-50 via-slate-50 to-emerald-50 p-4">
          <p className="text-sm font-semibold text-slate-900">
            Hi {user?.displayName || "there"}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            You&rsquo;re building healthier money habits.
          </p>
          <PrimaryButton className="mt-4 w-full" onClick={signOut}>
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </PrimaryButton>
        </div>
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Overview</p>
            <p className="text-lg font-semibold text-slate-900">{navItems.find((item) => pathname.startsWith(item.href))?.label || "Dashboard"}</p>
          </div>
          <div className="flex items-center gap-4">
            <button className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 md:hidden" onClick={() => setOpen(true)}>
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-3 md:flex">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {user?.displayName || "Community Member"}
                </p>
                <p className="text-xs text-slate-500">{user?.email || "coach@brightpocket"}</p>
              </div>
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-200 to-emerald-200" />
            </div>
          </div>
        </div>
        <main className="flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}

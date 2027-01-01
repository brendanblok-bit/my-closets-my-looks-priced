"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function PricingContent() {
  const searchParams = useSearchParams();
  const status = searchParams.get("status");
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/credits")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.credits_remaining === "number") {
          setCreditsRemaining(data.credits_remaining);
        }
      })
      .catch(() => {});
  }, []);

  async function startCheckout(plan: "app_unlock" | "credits_25") {
    setLoadingPlan(plan);
    setError(null);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not start checkout.");
      } else if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      setError("Network error while connecting to Stripe.");
    } finally {
      setLoadingPlan(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Pricing &amp; AI Credits
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Simple one-time unlock with a unified credit pool for try-ons, custom poses, and ad-hoc price refreshes.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {creditsRemaining !== null && (
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {creditsRemaining} credits left
            </span>
          )}
          <Link href="/" className="font-medium text-slate-700 underline">
            Back to Dashboard
          </Link>
        </div>
      </div>

      {status === "success" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          Payment succeeded! Your credits have been queued via the Stripe webhook.
        </div>
      )}

      {status === "canceled" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          Checkout was canceled. No charges were made.
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border-2 border-slate-900 bg-white p-6 shadow-md">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Closet App Unlock</h2>
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                One-Time
              </span>
            </div>
            <p className="text-3xl font-extrabold text-slate-900">
              $4.99<span className="text-sm font-medium text-slate-500"> one-time</span>
            </p>
            <ul className="space-y-2 text-xs text-slate-600">
              <li>• Unlimited closet archive, keywords &amp; multi-closet zones</li>
              <li>• 1 GB compressed WebP cloud storage (~6,500 photos)</li>
              <li>• Household Dress Profiles (5 reference looks per area)</li>
              <li>• Initial pricing comps stamped with date &amp; sources</li>
              <li>• <strong>50 Unified Starter AI Credits</strong> (try-ons, poses, price refreshes)</li>
            </ul>
          </div>
          <button
            type="button"
            disabled={loadingPlan === "app_unlock"}
            onClick={() => startCheckout("app_unlock")}
            className="mt-6 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loadingPlan === "app_unlock" ? "Redirecting..." : "Unlock App — $4.99"}
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">AI Credit Pack</h2>
            <p className="text-3xl font-extrabold text-slate-900">
              $2.99<span className="text-sm font-medium text-slate-500"> one-time</span>
            </p>
            <ul className="space-y-2 text-xs text-slate-600">
              <li>• <strong>+25 Unified AI Credits</strong> (never expire)</li>
              <li>• Use for virtual try-ons &amp; pose cycling</li>
              <li>• Generate new reference poses in Settings</li>
              <li>• Ad-hoc resale price refreshes with updated dates</li>
            </ul>
          </div>
          <button
            type="button"
            disabled={loadingPlan === "credits_25"}
            onClick={() => startCheckout("credits_25")}
            className="mt-6 rounded-lg border border-slate-900 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
          >
            {loadingPlan === "credits_25" ? "Redirecting..." : "Buy 25 Credits — $2.99"}
          </button>
        </div>
      </div>

      <p className="text-center text-xs text-slate-500">
        Required in <code className="rounded bg-slate-100 px-1 py-0.5">.env.local</code>:{" "}
        <code className="rounded bg-slate-100 px-1 py-0.5">STRIPE_SECRET_KEY</code>,{" "}
        <code className="rounded bg-slate-100 px-1 py-0.5">STRIPE_WEBHOOK_SECRET</code>,{" "}
        <code className="rounded bg-slate-100 px-1 py-0.5">STRIPE_PRICE_APP_UNLOCK</code>, and{" "}
        <code className="rounded bg-slate-100 px-1 py-0.5">STRIPE_PRICE_CREDITS_25</code>.
      </p>
    </div>
  );
}

export default function PricingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading plans...</div>}>
      <PricingContent />
    </Suspense>
  );
}
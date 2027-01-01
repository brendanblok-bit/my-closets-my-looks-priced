"use client";
import { useState } from "react";
import Link from "next/link";

function PhotoSlot({
  name,
  label,
  badge,
  required,
  preview,
  onChange
}: {
  name: string;
  label: string;
  badge: string;
  required?: boolean;
  preview: string | null;
  onChange: (file: File | null) => void;
}) {
  return (
    <label className="group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center transition hover:border-slate-500 hover:bg-slate-100">
      <input
        type="file"
        name={name}
        accept="image/*"
        required={required}
        className="sr-only"
        onChange={(e) => onChange(e.target.files?.[0] || null)}
      />
      {preview ? (
        <img
          src={preview}
          alt={label}
          className="mb-3 h-36 w-full rounded-lg object-cover shadow-sm"
        />
      ) : (
        <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm ring-1 ring-slate-200">
          +
        </div>
      )}
      <span className="text-sm font-semibold text-slate-900">{label}</span>
      <span
        className={`mt-1 rounded-full px-2 py-0.5 text-xs font-medium ${
          required
            ? "bg-amber-100 text-amber-800"
            : "bg-slate-200 text-slate-700"
        }`}
      >
        {badge}
      </span>
      <span className="mt-2 text-xs text-slate-500">
        {preview ? "Click to replace photo" : "Click to choose image"}
      </span>
    </label>
  );
}

export default function UploadPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<{
    front: string | null;
    tag: string | null;
    flaw: string | null;
  }>({ front: null, tag: null, flaw: null });

  function handleFile(slot: "front" | "tag" | "flaw", file: File | null) {
    setPreviews((prev) => ({
      ...prev,
      [slot]: file ? URL.createObjectURL(file) : null
    }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/extract", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Upload failed");
      else setResult(data);
    } catch {
      setError("Network error while analyzing photos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Upload Item for Pricing
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Add a front photo and a clear neck/care tag photo so Gemini can pull exact brand, size, and style codes.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <PhotoSlot
            name="front"
            label="Front Photo"
            badge="Required"
            required
            preview={previews.front}
            onChange={(f) => handleFile("front", f)}
          />
          <PhotoSlot
            name="tag"
            label="Neck / Care Tag"
            badge="Recommended"
            preview={previews.tag}
            onChange={(f) => handleFile("tag", f)}
          />
          <PhotoSlot
            name="flaw"
            label="Flaw Close-up"
            badge="Optional"
            preview={previews.flaw}
            onChange={(f) => handleFile("flaw", f)}
          />
        </div>

        <div>
          <label
            htmlFor="notes"
            className="mb-1.5 block text-sm font-semibold text-slate-900"
          >
            Notes / Labels
          </label>
          <input
            id="notes"
            type="text"
            name="notes"
            placeholder="e.g. Men's Large, light fade on left cuff, smoke-free home"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-1">
          <Link
            href="/"
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Analyzing photos..." : "Extract & Price"}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Saved to Inventory
              </p>
              <h2 className="text-lg font-bold text-slate-900">
                {result.attributes?.brand} {result.attributes?.item_type}
              </h2>
            </div>
            <Link
              href="/"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              View on Dashboard →
            </Link>
          </div>

          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-white p-3 ring-1 ring-emerald-200/70">
              <p className="text-xs text-slate-500">Size / Color</p>
              <p className="font-semibold text-slate-900">
                {result.attributes?.size || "?"} · {result.attributes?.color || "?"}
              </p>
            </div>
            <div className="rounded-lg bg-white p-3 ring-1 ring-emerald-200/70">
              <p className="text-xs text-slate-500">Est. Retail MSRP</p>
              <p className="font-semibold text-slate-900">
                ${result.initial_pricing?.retail_msrp ?? "?"}
              </p>
            </div>
            <div className="rounded-lg bg-white p-3 ring-1 ring-emerald-200/70">
              <p className="text-xs text-slate-500">Est. Used Median</p>
              <p className="font-semibold text-emerald-700">
                ${result.initial_pricing?.estimated_used_median ?? "?"}
              </p>
            </div>
          </div>

          <details className="text-xs text-slate-600">
            <summary className="cursor-pointer font-medium hover:text-slate-900">
              View raw extracted JSON
            </summary>
            <pre className="mt-2 overflow-auto rounded-lg bg-slate-900 p-4 text-slate-100">
              {JSON.stringify(result, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
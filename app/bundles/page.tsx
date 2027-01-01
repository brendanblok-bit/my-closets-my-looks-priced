"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

export default function BundlesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/items")
      .then((r) => r.json())
      .then((data) => setItems(Array.isArray(data) ? data : []));
  }, []);

  const lowValue = items.filter((i) => (i.pricing?.estimated_used_median || 0) < 18 && i.status !== "sold");
  const groups: Record<string, any[]> = {};

  for (const item of lowValue) {
    const key = `Men's ${item.attributes?.size || "Unknown"} ${item.attributes?.item_type || "Clothing"}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }

  function copyLot(key: string, group: any[]) {
    const total = group.reduce((sum, i) => sum + (i.pricing?.estimated_used_median || 0), 0);
    const localPrice = Math.round(total * 0.6);
    const brands = group.map((i) => `- ${i.attributes?.brand} (${i.attributes?.color})`).join("\n");
    const text = `Lot of ${group.length} ${key} - $${localPrice}\n\nIncludes:\n${brands}\n\nLocal pickup, cash/Venmo.`;
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Local Bundle Suggestions (FB Marketplace)</h1>
        <Link href="/" className="text-sm underline">Back to Dashboard</Link>
      </div>

      {Object.keys(groups).length === 0 ? (
        <p className="text-gray-500 text-sm">No low-value items flagged for bundling yet.</p>
      ) : (
        <div className="space-y-4">
          {Object.entries(groups).map(([key, group]) => {
            const total = group.reduce((sum, i) => sum + (i.pricing?.estimated_used_median || 0), 0);
            return (
              <div key={key} className="border rounded-lg p-4 bg-white space-y-2">
                <div className="flex justify-between items-center">
                  <h2 className="font-semibold">{key} (Lot of {group.length})</h2>
                  <button
                    onClick={() => copyLot(key, group)}
                    className="bg-black text-white text-xs px-3 py-1.5 rounded"
                  >
                    {copied === key ? "Copied!" : `Copy FB Listing (~$${Math.round(total * 0.6)})`}
                  </button>
                </div>
                <ul className="text-sm text-gray-700 list-disc pl-5">
                  {group.map((i) => (
                    <li key={i.id}>
                      {i.attributes?.brand} — {i.attributes?.color} (est. ${i.pricing?.estimated_used_median})
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
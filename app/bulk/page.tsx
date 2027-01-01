"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  STANDARD_CATEGORIES,
  DEFAULT_SIZES_MAP,
  loadDefaultSizes,
  getDefaultSizeForType,
  normalizeProductType
} from "@/lib/sizes";
import { compressImageToWebP, formatBytes } from "@/lib/image";

interface GroupPhoto {
  index: number;
  role: string;
  rotation?: number;
}

interface BulkGroup {
  group_label?: string;
  confidence?: string;
  needs_clarification?: boolean;
  clarification_question?: string;
  photos: GroupPhoto[];
  attributes?: {
    brand?: string;
    item_type?: string;
    sub_category?: string;
    size?: string;
    color?: string;
    condition_notes?: string;
  };
  estimated_used_median?: number;
  retail_msrp?: number;
  draft_description?: string;
}

const KNOWN_SUBCATEGORIES = [
  "Long Sleeve",
  "Short Sleeve",
  "Button Up",
  "Dress Shirt",
  "Polo",
  "Cutoff Sleeve",
  "Quarter Zip",
  "Crewneck",
  "Hoodie",
  "Cardigan",
  "Jeans",
  "Chinos",
  "Shorts",
  "Joggers",
  "Sneakers",
  "Boots",
  "Dress Shoes",
  "Jacket",
  "Coat",
  "Vest"
];

function findSimilarSubcategory(input: string, existing: string[]): string | null {
  const clean = input.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (clean.length < 3) return null;

  for (const candidate of existing) {
    const candClean = candidate.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (candClean === clean) return null; // Exact match already
    if (candClean.includes(clean) || clean.includes(candClean)) {
      return candidate;
    }
  }
  return null;
}

export default function BulkUploadPage() {
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [compressionNote, setCompressionNote] = useState<string | null>(null);
  const [files, setFiles] = useState<{ index: number; url: string }[]>([]);
  const [groups, setGroups] = useState<BulkGroup[]>([]);
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [savedIndexes, setSavedIndexes] = useState<number[]>([]);
  const [selectedIndexes, setSelectedIndexes] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sizesMap, setSizesMap] = useState<Record<string, string>>({
    ...DEFAULT_SIZES_MAP
  });

  useEffect(() => {
    setSizesMap(loadDefaultSizes());
  }, []);

  const allSubcategories = Array.from(
    new Set([
      ...KNOWN_SUBCATEGORIES,
      ...groups.map((g) => (g.attributes?.sub_category || "").trim()).filter(Boolean)
    ])
  );

  function updateGroupField(groupIdx: number, field: "group_label" | "draft_description", value: string) {
    setGroups((prev) => {
      const next = [...prev];
      next[groupIdx] = { ...next[groupIdx], [field]: value };
      return next;
    });
  }

  function updateGroupAttr(groupIdx: number, field: string, value: string) {
    setGroups((prev) => {
      const next = [...prev];
      next[groupIdx] = {
        ...next[groupIdx],
        attributes: {
          ...(next[groupIdx].attributes || {}),
          [field]: value
        }
      };
      return next;
    });
  }

  function deleteGroup(groupIdx: number) {
    setGroups((prev) => prev.filter((_, i) => i !== groupIdx));
    setSavedIndexes((prev) =>
      prev.filter((i) => i !== groupIdx).map((i) => (i > groupIdx ? i - 1 : i))
    );
    setSelectedIndexes((prev) =>
      prev.filter((i) => i !== groupIdx).map((i) => (i > groupIdx ? i - 1 : i))
    );
  }

  function clearSaved() {
    const keepIndexes = groups.map((_, i) => i).filter((i) => !savedIndexes.includes(i));
    setGroups(keepIndexes.map((i) => groups[i]));
    setSavedIndexes([]);
    setSelectedIndexes([]);
  }

  function clearAll() {
    if (!confirm("Clear all items from this import screen? (Items already saved stay on your Dashboard.)")) {
      return;
    }
    setGroups([]);
    setFiles([]);
    setSavedIndexes([]);
    setSelectedIndexes([]);
    setRotations({});
    setCompressionNote(null);
  }

  async function handleBulkUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;

    setLoading(true);
    setError(null);
    setGroups([]);
    setSavedIndexes([]);
    setSelectedIndexes([]);
    setRotations({});
    setCompressionNote(null);

    const currentSizes = loadDefaultSizes();
    setSizesMap(currentSizes);

    try {
      const rawFiles = Array.from(selected);
      const rawTotal = rawFiles.reduce((sum, f) => sum + f.size, 0);

      setStatusText(`Compressing ${rawFiles.length} photo(s) to WebP...`);
      const compressedFiles = await Promise.all(
        rawFiles.map((file) => compressImageToWebP(file))
      );
      const compressedTotal = compressedFiles.reduce((sum, f) => sum + f.size, 0);
      setCompressionNote(
        `Compressed ${rawFiles.length} photo(s): ${formatBytes(rawTotal)} → ${formatBytes(compressedTotal)}`
      );

      setStatusText("Grouping photos with Gemini...");
      const formData = new FormData();
      compressedFiles.forEach((file) => formData.append("photos", file));

      const res = await fetch("/api/bulk-group", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Grouping failed");
      } else {
        const nextGroups: BulkGroup[] = (data.groups || []).map((g: BulkGroup) => {
          const normalizedCat = normalizeProductType(g.attributes?.item_type);
          const detected = g.attributes?.size?.trim();
          const hasValidDetected =
            detected && !["?", "unknown", "n/a", "none", "null"].includes(detected.toLowerCase());
          const fallbackSize = getDefaultSizeForType(normalizedCat, currentSizes);
          const autoLabel =
            g.group_label ||
            `${g.attributes?.brand || ""} ${normalizedCat}`.trim() ||
            "Untitled Item";
          return {
            ...g,
            group_label: autoLabel,
            attributes: {
              ...(g.attributes || {}),
              item_type: normalizedCat,
              sub_category: g.attributes?.sub_category || "",
              size: hasValidDetected ? detected : fallbackSize
            }
          };
        });

        const initialRotations: Record<number, number> = {};
        nextGroups.forEach((g) =>
          g.photos?.forEach((p) => {
            initialRotations[p.index] = p.rotation || 0;
          })
        );
        setFiles(data.files || []);
        setGroups(nextGroups);
        setRotations(initialRotations);
      }
    } catch (err: any) {
      setError(err.message || "Error compressing or grouping photos.");
    } finally {
      setLoading(false);
      setStatusText(null);
      e.target.value = "";
    }
  }

  function rotatePhoto(photoIndex: number) {
    setRotations((prev) => ({
      ...prev,
      [photoIndex]: ((prev[photoIndex] || 0) + 90) % 360
    }));
  }

  function mergeInto(sourceIdx: number, targetIdx: number) {
    if (sourceIdx === targetIdx || targetIdx < 0 || targetIdx >= groups.length) return;
    setGroups((prev) => {
      const next = [...prev];
      const source = next[sourceIdx];
      const target = next[targetIdx];
      next[targetIdx] = {
        ...target,
        photos: [...(target.photos || []), ...(source.photos || [])],
        needs_clarification: false
      };
      next.splice(sourceIdx, 1);
      return next;
    });
    setSavedIndexes((prev) =>
      prev.filter((i) => i !== sourceIdx).map((i) => (i > sourceIdx ? i - 1 : i))
    );
    setSelectedIndexes((prev) =>
      prev.filter((i) => i !== sourceIdx).map((i) => (i > sourceIdx ? i - 1 : i))
    );
  }

  function splitPhotoOut(groupIdx: number, photoIndex: number) {
    setGroups((prev) => {
      const next = [...prev];
      const group = next[groupIdx];
      if (!group.photos || group.photos.length <= 1) return prev;

      const photoToSplit = group.photos.find((p) => p.index === photoIndex);
      if (!photoToSplit) return prev;

      next[groupIdx] = {
        ...group,
        photos: group.photos.filter((p) => p.index !== photoIndex)
      };

      const newGroup: BulkGroup = {
        group_label: `Split Item (Photo #${photoIndex})`,
        confidence: "low",
        needs_clarification: true,
        clarification_question: "Confirm label, category, sub-category, and size.",
        photos: [{ ...photoToSplit, role: "front" }],
        attributes: {
          brand: "",
          item_type: STANDARD_CATEGORIES[0],
          sub_category: "",
          size: getDefaultSizeForType(STANDARD_CATEGORIES[0], sizesMap),
          color: group.attributes?.color || ""
        }
      };

      next.splice(groupIdx + 1, 0, newGroup);
      return next;
    });
  }

  async function saveGroup(group: BulkGroup, groupIdx: number) {
    const getUrl = (role: string) => {
      const match = group.photos?.find((p) => p.role === role);
      return match ? files.find((f) => f.index === match.index)?.url : null;
    };

    const frontUrl =
      getUrl("front") || files.find((f) => f.index === group.photos?.[0]?.index)?.url;

    const res = await fetch("/api/bulk-save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        front_photo: frontUrl,
        tag_photo: getUrl("tag"),
        flaw_photo: getUrl("flaw"),
        attributes: {
          ...(group.attributes || {}),
          brand: group.attributes?.brand || "",
          item_type: group.attributes?.item_type || STANDARD_CATEGORIES[0]
        },
        pricing: {
          retail_msrp: group.retail_msrp,
          estimated_used_median: group.estimated_used_median
        },
        listing_copy: { description: group.draft_description || "" },
        clarification_question: group.clarification_question,
        clarification_answer: answers[groupIdx] || ""
      })
    });

    if (res.ok) {
      setSavedIndexes((prev) => (prev.includes(groupIdx) ? prev : [...prev, groupIdx]));
      setSelectedIndexes((prev) => prev.filter((i) => i !== groupIdx));
    }
  }

  async function saveSelectedGroups() {
    for (const idx of selectedIndexes) {
      if (!savedIndexes.includes(idx) && groups[idx]) {
        await saveGroup(groups[idx], idx);
      }
    }
  }

  const unsavedIndexes = groups
    .map((_, i) => i)
    .filter((i) => !savedIndexes.includes(i));
  const allUnsavedSelected =
    unsavedIndexes.length > 0 &&
    unsavedIndexes.every((i) => selectedIndexes.includes(i));

  function toggleSelectAll() {
    if (allUnsavedSelected) {
      setSelectedIndexes([]);
    } else {
      setSelectedIndexes(unsavedIndexes);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Bulk Photo Import &amp; AI Grouping
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Photos auto-compress to WebP (max 1200px). Saving here does <strong>not</strong> use AI try-on credits—you run try-ons later on the Dashboard.
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm font-medium">
          <Link href="/settings" className="text-slate-600 underline hover:text-slate-900">
            Size Defaults
          </Link>
          <Link href="/" className="text-slate-700 underline">
            Back to Dashboard
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6">
        <div className="flex flex-wrap items-center gap-4">
          <label className="cursor-pointer rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">
            {loading ? statusText || "Processing..." : "Select Multiple Photos"}
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleBulkUpload}
              className="sr-only"
              disabled={loading}
            />
          </label>
          <span className="text-sm text-slate-500">
            Tip: Drop 10–25 photos per batch. Missing sizes use your Settings defaults.
          </span>
        </div>

        {compressionNote && (
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            {compressionNote}
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {groups.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
          <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={allUnsavedSelected}
              onChange={toggleSelectAll}
              disabled={unsavedIndexes.length === 0}
              className="h-4 w-4 rounded border-slate-300"
            />
            Select all unsaved ({unsavedIndexes.length})
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIndexes.length > 0 && (
              <button
                type="button"
                onClick={saveSelectedGroups}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 font-semibold text-white hover:bg-slate-800"
              >
                Confirm &amp; Save Selected ({selectedIndexes.length})
              </button>
            )}
            {savedIndexes.length > 0 && (
              <button
                type="button"
                onClick={clearSaved}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
              >
                Clear Saved ({savedIndexes.length})
              </button>
            )}
            <button
              type="button"
              onClick={clearAll}
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-700 hover:bg-red-100"
            >
              Clear All
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {groups.map((group, idx) => {
          const isSaved = savedIndexes.includes(idx);
          const isSelected = selectedIndexes.includes(idx);
          const fallbackPlaceholder = getDefaultSizeForType(group.attributes?.item_type, sizesMap);
          const suggestion = findSimilarSubcategory(
            group.attributes?.sub_category || "",
            allSubcategories
          );

          return (
            <div
              key={idx}
              className={`rounded-2xl border p-5 shadow-sm ${
                isSaved
                  ? "border-emerald-200 bg-emerald-50/60"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  {!isSaved && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() =>
                        setSelectedIndexes((prev) =>
                          prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                        )
                      }
                      className="h-4 w-4 shrink-0 rounded border-slate-300"
                      aria-label={`Select item ${idx + 1}`}
                    />
                  )}
                  <input
                    type="text"
                    disabled={isSaved}
                    value={group.group_label || ""}
                    onChange={(e) => updateGroupField(idx, "group_label", e.target.value)}
                    placeholder="Item Title / Label..."
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-base font-bold text-slate-900 disabled:bg-slate-100"
                  />
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                      group.confidence === "high"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {group.confidence || "draft"}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {!isSaved && groups.length > 1 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value !== "") {
                          mergeInto(idx, Number(e.target.value));
                          e.target.value = "";
                        }
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      <option value="">Merge into...</option>
                      {groups.map((other, oIdx) =>
                        oIdx === idx ? null : (
                          <option key={oIdx} value={oIdx}>
                            {other.group_label || `Group #${oIdx + 1}`}
                          </option>
                        )
                      )}
                    </select>
                  )}

                  {!isSaved && (
                    <button
                      type="button"
                      onClick={() => deleteGroup(idx)}
                      className="whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      Delete
                    </button>
                  )}

                  <button
                    onClick={() => saveGroup(group, idx)}
                    disabled={isSaved}
                    className="whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-emerald-700"
                  >
                    {isSaved ? "Saved ✓" : "Confirm & Save"}
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <label className="flex items-center gap-1.5">
                  <span className="font-medium text-slate-700">Category:</span>
                  <select
                    disabled={isSaved}
                    value={group.attributes?.item_type || STANDARD_CATEGORIES[0]}
                    onChange={(e) => updateGroupAttr(idx, "item_type", e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-900 disabled:bg-slate-100"
                  >
                    {STANDARD_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="flex items-center gap-1.5">
                    <span className="font-medium text-slate-700">Sub-category:</span>
                    <input
                      type="text"
                      disabled={isSaved}
                      value={group.attributes?.sub_category || ""}
                      onChange={(e) => updateGroupAttr(idx, "sub_category", e.target.value)}
                      placeholder="Long Sleeve, Button Up..."
                      className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 disabled:bg-slate-100"
                    />
                  </label>
                  {!isSaved && suggestion && (
                    <button
                      type="button"
                      onClick={() => updateGroupAttr(idx, "sub_category", suggestion)}
                      className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-200"
                    >
                      Did you mean &ldquo;{suggestion}&rdquo;?
                    </button>
                  )}
                </div>

                <label className="flex items-center gap-1.5">
                  <span className="font-medium text-slate-700">Size:</span>
                  <input
                    type="text"
                    disabled={isSaved}
                    value={group.attributes?.size || ""}
                    onChange={(e) => updateGroupAttr(idx, "size", e.target.value)}
                    placeholder={fallbackPlaceholder}
                    className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900 disabled:bg-slate-100"
                  />
                </label>
                <span>
                  {group.attributes?.color || "?"} · Est. Used{" "}
                  <strong>${group.estimated_used_median ?? "?"}</strong>
                </span>
              </div>

              <div className="mt-3">
                <input
                  type="text"
                  disabled={isSaved}
                  value={group.draft_description || ""}
                  onChange={(e) => updateGroupField(idx, "draft_description", e.target.value)}
                  placeholder="Free-text description or notes (no AI needed)..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none disabled:bg-slate-100"
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-4">
                {group.photos?.map((p) => {
                  const file = files.find((f) => f.index === p.index);
                  if (!file) return null;
                  const deg = rotations[p.index] || 0;

                  return (
                    <div key={p.index} className="flex w-28 flex-col items-center gap-1.5">
                      <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                        <img
                          src={file.url}
                          alt={`Photo ${p.index}`}
                          style={{ transform: `rotate(${deg}deg)` }}
                          className="h-24 w-24 object-cover transition-transform duration-200"
                        />
                      </div>
                      <span className="inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-700">
                        {p.role}
                      </span>
                      {!isSaved && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => rotatePhoto(p.index)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-50"
                            title="Rotate 90° clockwise"
                          >
                            ↻ Rotate
                          </button>
                          {group.photos.length > 1 && (
                            <button
                              type="button"
                              onClick={() => splitPhotoOut(idx, p.index)}
                              className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 hover:bg-amber-100"
                              title="Split into its own card"
                            >
                              Split Out
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {group.clarification_question && !isSaved && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                  <p className="text-xs font-semibold text-amber-900">
                    Note: {group.clarification_question}
                  </p>
                  <input
                    type="text"
                    value={answers[idx] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    placeholder="Optional note saved with the listing..."
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
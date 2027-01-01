"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  STANDARD_CATEGORIES,
  DEFAULT_SIZES_MAP,
  CATEGORY_PLACEHOLDERS
} from "@/lib/sizes";
import {
  loadStorageSettings,
  saveStorageSettings,
  StorageSettings,
  ClosetConfig,
  ClosetTheme,
  CLOSET_THEME_OPTIONS,
  loadClosetConfigs,
  saveClosetConfigs,
  loadDefaultCloset,
  saveDefaultCloset
} from "@/lib/storage";
import {
  BODY_AREAS,
  BodyArea,
  DressProfile,
  MAX_REFS_PER_AREA,
  emptyAreaReferenceMap,
  loadProfiles,
  saveProfiles,
  loadActiveProfileId,
  saveActiveProfileId,
  syncLegacyKeysFromProfile
} from "@/lib/profiles";
import { compressImageToWebP } from "@/lib/image";

const PROFILE_MODEL_FIT_KEY = "closet_pricer_profile_model_fit_v1";

type ModelFitOption = "mens" | "womens" | "neutral";

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read compressed photo."));
    reader.readAsDataURL(file);
  });
}

export default function SettingsPage() {
  const [profiles, setProfiles] = useState<DressProfile[]>([]);
  const [activeId, setActiveId] = useState<string>("profile_main");
  const [activeArea, setActiveArea] = useState<BodyArea>("upper");
  const [newProfileName, setNewProfileName] = useState("");
  const [modelFitByProfile, setModelFitByProfile] = useState<
    Record<string, ModelFitOption>
  >({});
  const [closetConfigs, setClosetConfigs] = useState<ClosetConfig[]>([]);
  const [defaultCloset, setDefaultCloset] = useState<string>("All Closets");
  const [storage, setStorage] = useState<StorageSettings>({
    provider: "local",
    folderName: "MCMLP Archive",
    connected: true
  });
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);
  const [posePrompt, setPosePrompt] = useState("");
  const [replaceSlot, setReplaceSlot] = useState<number>(0);
  const [poseLoading, setPoseLoading] = useState(false);
  const [refLoading, setRefLoading] = useState(false);
  const [backupLoading, setBackupLoading] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function loadCredits() {
    try {
      const res = await fetch("/api/credits");
      if (res.ok) {
        const data = await res.json();
        setCreditsRemaining(data.credits_remaining);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const loadedProfiles = loadProfiles();
    const initialActive = loadActiveProfileId(loadedProfiles);
    setProfiles(loadedProfiles);
    setActiveId(initialActive);
    setClosetConfigs(loadClosetConfigs());
    setDefaultCloset(loadDefaultCloset());
    setStorage(loadStorageSettings());
    try {
      const rawFit = localStorage.getItem(PROFILE_MODEL_FIT_KEY);
      if (rawFit) setModelFitByProfile(JSON.parse(rawFit));
    } catch {
      // ignore
    }
    loadCredits();
  }, []);

  const activeProfile =
    profiles.find((p) => p.id === activeId) || profiles[0];

  const areaPhotos = activeProfile?.referencePhotosByArea?.[activeArea] || [];
  const activeModelFit: ModelFitOption =
    modelFitByProfile[activeId] || "neutral";

  function flash(msg: string) {
    setSavedMessage(msg);
    setTimeout(() => setSavedMessage(null), 2500);
  }

  function updateModelFit(profileId: string, fit: ModelFitOption) {
    setModelFitByProfile((prev) => {
      const next = { ...prev, [profileId]: fit };
      try {
        localStorage.setItem(PROFILE_MODEL_FIT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function switchProfile(id: string) {
    setActiveId(id);
    saveActiveProfileId(id);
    const chosen = profiles.find((p) => p.id === id);
    if (chosen) syncLegacyKeysFromProfile(chosen);
  }

  function addProfile() {
    const name = newProfileName.trim();
    if (!name) return;
    const created: DressProfile = {
      id: `profile_${Date.now()}`,
      name,
      sizes: { ...DEFAULT_SIZES_MAP },
      referencePhotosByArea: emptyAreaReferenceMap()
    };
    const next = [...profiles, created];
    setProfiles(next);
    try {
      saveProfiles(next);
      setActiveId(created.id);
      saveActiveProfileId(created.id);
      syncLegacyKeysFromProfile(created);
      updateModelFit(created.id, "neutral");
      setNewProfileName("");
      flash(`Added profile "${name}".`);
    } catch {
      setErrorMessage(
        "Browser localStorage is full (~5 MB limit). Remove older photos or move to Cloudflare R2."
      );
    }
  }

  function deleteProfile(id: string) {
    if (profiles.length <= 1) return;
    if (!confirm("Delete this dress profile? Items already saved will stay in your closet.")) return;
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    try {
      saveProfiles(next);
      const fallback = next[0];
      setActiveId(fallback.id);
      saveActiveProfileId(fallback.id);
      syncLegacyKeysFromProfile(fallback);
      flash("Profile removed.");
    } catch {
      setErrorMessage("Could not update localStorage after removing profile.");
    }
  }

  function updateActiveSize(category: string, value: string) {
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === activeId
          ? { ...p, sizes: { ...p.sizes, [category]: value } }
          : p
      )
    );
  }

  function updateClosetName(idx: number, newName: string) {
    setClosetConfigs((prev) => {
      const oldName = prev[idx]?.name;
      const next = [...prev];
      next[idx] = { ...next[idx], name: newName };
      if (defaultCloset === oldName) {
        setDefaultCloset(newName);
      }
      return next;
    });
  }

  function addCloset() {
    const newId = `closet_${Date.now()}`;
    const nextIndex = closetConfigs.length + 1;
    const newCloset: ClosetConfig = {
      id: newId,
      name: `New Closet ${nextIndex}`,
      enabled: true,
      theme: "reachin"
    };
    setClosetConfigs((prev) => [...prev, newCloset]);
  }

  function removeCloset(id: string, name: string) {
    if (closetConfigs.length <= 1) return;
    if (
      !confirm(
        `Remove "${name}" from your closets list? Items saved inside it will stay in Inventory.`
      )
    ) {
      return;
    }
    setClosetConfigs((prev) => prev.filter((c) => c.id !== id));
    if (defaultCloset === name) {
      setDefaultCloset("All Closets");
    }
  }

  async function handleAddAreaPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    if (!activeProfile) return;
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    setRefLoading(true);
    setErrorMessage(null);

    try {
      const currentList = activeProfile.referencePhotosByArea?.[activeArea] || [];
      const remaining = Math.max(0, MAX_REFS_PER_AREA - currentList.length);
      if (remaining === 0) {
        setErrorMessage(
          `You already have ${MAX_REFS_PER_AREA} photos for ${activeArea}. Remove one first.`
        );
        return;
      }

      const filesToAdd = Array.from(selected).slice(0, remaining);
      const newUrls: string[] = [];

      for (const file of filesToAdd) {
        const compressed = await compressImageToWebP(file);
        const dataUrl = await fileToDataUrl(compressed);
        newUrls.push(dataUrl);
      }

      const updatedList = [...currentList, ...newUrls].slice(0, MAX_REFS_PER_AREA);
      const next = profiles.map((p) =>
        p.id === activeId
          ? {
              ...p,
              referencePhotosByArea: {
                ...(p.referencePhotosByArea || emptyAreaReferenceMap()),
                [activeArea]: updatedList
              }
            }
          : p
      );

      setProfiles(next);

      try {
        saveProfiles(next);
        const updated = next.find((p) => p.id === activeId);
        if (updated) syncLegacyKeysFromProfile(updated);
        flash(`Saved ${newUrls.length} photo(s) to ${activeArea}.`);
      } catch {
        setErrorMessage(
          "Photo loaded, but browser localStorage is full (~5 MB limit). Remove older photos or move to Cloudflare R2."
        );
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Could not add reference photo.");
    } finally {
      setRefLoading(false);
      e.target.value = "";
    }
  }

  function removeAreaPhoto(idx: number) {
    const next = profiles.map((p) =>
      p.id === activeId
        ? {
            ...p,
            referencePhotosByArea: {
              ...(p.referencePhotosByArea || emptyAreaReferenceMap()),
              [activeArea]: (p.referencePhotosByArea?.[activeArea] || []).filter(
                (_, i) => i !== idx
              )
            }
          }
        : p
    );
    setProfiles(next);
    try {
      saveProfiles(next);
      const updated = next.find((p) => p.id === activeId);
      if (updated) syncLegacyKeysFromProfile(updated);
    } catch {
      setErrorMessage("Could not save changes to localStorage.");
    }
  }

  async function handleGeneratePose() {
    if (!activeProfile) return;
    if (!posePrompt.trim()) {
      setErrorMessage("Describe the pose or look you want to generate.");
      return;
    }
    setPoseLoading(true);
    setErrorMessage(null);

    try {
      const basePhoto =
        areaPhotos[0] || activeProfile.referencePhotosByArea?.upper?.[0] || null;
      const res = await fetch("/api/generate-pose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          area: activeArea,
          basePhotoDataUrl: basePhoto,
          posePrompt: posePrompt.trim(),
          modelFit: activeModelFit
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Could not generate pose.");
        return;
      }

      const currentList = [...(activeProfile.referencePhotosByArea?.[activeArea] || [])];
      if (currentList.length < MAX_REFS_PER_AREA && replaceSlot >= currentList.length) {
        currentList.push(data.dataUrl);
      } else {
        const idx = Math.min(Math.max(0, replaceSlot), Math.max(0, currentList.length - 1));
        if (currentList.length === 0) {
          currentList.push(data.dataUrl);
        } else {
          currentList[idx] = data.dataUrl;
        }
      }

      const next = profiles.map((p) =>
        p.id === activeId
          ? {
              ...p,
              referencePhotosByArea: {
                ...(p.referencePhotosByArea || emptyAreaReferenceMap()),
                [activeArea]: currentList.slice(0, MAX_REFS_PER_AREA)
              }
            }
          : p
      );
      setProfiles(next);

      try {
        saveProfiles(next);
        const updated = next.find((p) => p.id === activeId);
        if (updated) syncLegacyKeysFromProfile(updated);
      } catch {
        setErrorMessage(
          "Pose generated, but browser localStorage is full (~5 MB limit). Remove older photos or move to Cloudflare R2."
        );
      }

      setCreditsRemaining(data.credits_remaining);
      setPosePrompt("");
      flash("Generated pose saved to your reference slots (1 credit used).");
    } catch (err: any) {
      setErrorMessage(err.message || "Network error generating pose.");
    } finally {
      setPoseLoading(false);
    }
  }

  function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    const cleanedProfiles = profiles.map((p) => {
      const sizes: Record<string, string> = {};
      STANDARD_CATEGORIES.forEach((cat) => {
        sizes[cat] = (p.sizes[cat] || "").trim() || DEFAULT_SIZES_MAP[cat] || "L";
      });
      return { ...p, sizes };
    });
    const cleanedClosets = closetConfigs.map((cfg, idx) => ({
      ...cfg,
      name: cfg.name.trim() || `Closet ${idx + 1}`
    }));

    setProfiles(cleanedProfiles);
    setClosetConfigs(cleanedClosets);

    try {
      saveProfiles(cleanedProfiles);
      const active = cleanedProfiles.find((p) => p.id === activeId) || cleanedProfiles[0];
      if (active) syncLegacyKeysFromProfile(active);
      saveClosetConfigs(cleanedClosets);
      saveDefaultCloset(defaultCloset.trim() || "All Closets");
      saveStorageSettings(storage);
      localStorage.setItem(PROFILE_MODEL_FIT_KEY, JSON.stringify(modelFitByProfile));
      flash("All profiles, closets & settings saved.");
    } catch {
      setErrorMessage(
        "Browser localStorage is full (~5 MB limit). Remove older photos or move to Cloudflare R2."
      );
    }
  }

  async function handleExportBackup() {
    setBackupLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/backup");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Export failed.");

      const payload = {
        ...data,
        profiles,
        activeProfileId: activeId,
        modelFitByProfile,
        closetConfigs,
        defaultCloset,
        storage
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json"
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `closet-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash("Backup JSON downloaded.");
    } catch (err: any) {
      setErrorMessage(err.message || "Could not export backup.");
    } finally {
      setBackupLoading(false);
    }
  }

  async function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupLoading(true);
    setErrorMessage(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);

      if (Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        setProfiles(parsed.profiles);
        try {
          saveProfiles(parsed.profiles);
        } catch {
          setErrorMessage(
            "Profiles loaded, but browser localStorage is full (~5 MB limit)."
          );
        }
        const nextActive = parsed.activeProfileId || parsed.profiles[0].id;
        setActiveId(nextActive);
        saveActiveProfileId(nextActive);
        const activeObj =
          parsed.profiles.find((p: DressProfile) => p.id === nextActive) ||
          parsed.profiles[0];
        if (activeObj) syncLegacyKeysFromProfile(activeObj);
      }

      if (parsed.modelFitByProfile && typeof parsed.modelFitByProfile === "object") {
        setModelFitByProfile(parsed.modelFitByProfile);
        try {
          localStorage.setItem(
            PROFILE_MODEL_FIT_KEY,
            JSON.stringify(parsed.modelFitByProfile)
          );
        } catch {
          // ignore
        }
      }

      if (Array.isArray(parsed.closetConfigs) && parsed.closetConfigs.length > 0) {
        setClosetConfigs(parsed.closetConfigs);
        try {
          saveClosetConfigs(parsed.closetConfigs);
        } catch {
          // ignore
        }
      }

      if (typeof parsed.defaultCloset === "string" && parsed.defaultCloset.trim()) {
        setDefaultCloset(parsed.defaultCloset);
        try {
          saveDefaultCloset(parsed.defaultCloset);
        } catch {
          // ignore
        }
      }

      if (Array.isArray(parsed.items) && parsed.items.length > 0) {
        const res = await fetch("/api/backup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: parsed.items })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Import failed.");
        flash(`Imported ${data.importedCount} item(s), closets & profiles.`);
      } else {
        flash("Profiles & closet settings restored from backup.");
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Invalid backup JSON file.");
    } finally {
      setBackupLoading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            User Settings &amp; Dress Profiles
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage up to {MAX_REFS_PER_AREA} reference photos per body area, household profiles, custom closet names, default view, sizes, and backups.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {creditsRemaining !== null && (
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              {creditsRemaining} AI credits left
            </span>
          )}
          <Link href="/" className="font-medium text-slate-700 underline">
            Back to Closet
          </Link>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSaveAll} className="space-y-6">
        {/* TOP SAVE BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-sm">
          <span className="text-xs font-medium text-emerald-700">
            {savedMessage || "Remember to save after changing closets, profiles, or sizes."}
          </span>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Save All Settings
          </button>
        </div>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                House Closets &amp; Room Looks
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Enable closets, rename them to match your home, assign a room look image, and pick which view opens by default.
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
              <input
                type="radio"
                name="defaultCloset"
                checked={defaultCloset === "All Closets"}
                onChange={() => setDefaultCloset("All Closets")}
                className="h-3.5 w-3.5"
              />
              Default: All Closets Grid
            </label>
          </div>

          <div className="space-y-2.5">
            {closetConfigs.map((cfg, idx) => (
              <div
                key={cfg.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5"
              >
                <div className="flex flex-1 flex-wrap items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) => {
                      const next = [...closetConfigs];
                      next[idx] = { ...cfg, enabled: e.target.checked };
                      setClosetConfigs(next);
                      if (!e.target.checked && defaultCloset === cfg.name) {
                        setDefaultCloset("All Closets");
                      }
                    }}
                    className="h-4 w-4 rounded border-slate-300"
                    aria-label={`Enable ${cfg.name}`}
                  />

                  <input
                    type="text"
                    value={cfg.name}
                    onChange={(e) => updateClosetName(idx, e.target.value)}
                    disabled={!cfg.enabled}
                    placeholder="Closet name..."
                    className="w-52 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 disabled:opacity-50"
                  />

                  {cfg.enabled && (
                    <label className="flex cursor-pointer items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      <input
                        type="radio"
                        name="defaultCloset"
                        checked={defaultCloset === cfg.name}
                        onChange={() => setDefaultCloset(cfg.name)}
                        className="h-3 w-3"
                      />
                      Default
                    </label>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    disabled={!cfg.enabled}
                    value={cfg.theme}
                    onChange={(e) => {
                      const next = [...closetConfigs];
                      next[idx] = { ...cfg, theme: e.target.value as ClosetTheme };
                      setClosetConfigs(next);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 disabled:opacity-50"
                  >
                    {CLOSET_THEME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {closetConfigs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCloset(cfg.id, cfg.name)}
                      className="rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                      title={`Remove ${cfg.name}`}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={addCloset}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              + Add Closet
            </button>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Dress Profiles (Household)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Separate size and try-on profiles for yourself, your spouse, and kids.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profiles.map((p) => {
              const isActive = p.id === activeId;
              return (
                <div key={p.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => switchProfile(p.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {p.name}
                  </button>
                  {profiles.length > 1 && isActive && (
                    <button
                      type="button"
                      onClick={() => deleteProfile(p.id)}
                      className="ml-1 rounded-full bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-100"
                      title="Delete this profile"
                    >
                      ✕
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <input
              type="text"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              placeholder="New profile (e.g. Spouse, Kid 1)..."
              className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={addProfile}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              + Add Profile
            </button>
          </div>
        </section>

        {activeProfile && (
          <>
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Reference Photos &amp; Try-On Model — {activeProfile.name}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Upload up to {MAX_REFS_PER_AREA} looks per area (your own photos or any stand-in mannequin/model photo you prefer). Try-on automatically matches each garment to its area and cycles through your saved looks (`1 → 2 → 3 → 4 → 5`).
                </p>
              </div>

              {/* REQUIRED TRY-ON MODEL / FIT PREFERENCE */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-900">
                    Try-On Fit / Fallback Style <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    value={activeModelFit}
                    onChange={(e) =>
                      updateModelFit(activeId, e.target.value as ModelFitOption)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
                  >
                    <option value="neutral">Neutral / Ghost Mannequin (Recommended)</option>
                    <option value="mens">Men&apos;s / Masculine Fit</option>
                    <option value="womens">Women&apos;s / Feminine Fit</option>
                  </select>
                </div>
                <p className="text-[11px] text-slate-600">
                  <strong>Disclaimer:</strong> If no reference photos are uploaded for a body area, AI try-on will ask you to upload a photo or describe the look in &quot;Find New Look&quot;—and defaults to a neutral studio flat-lay / ghost mannequin so no generic face or skin tone is assumed.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {BODY_AREAS.map((area) => {
                  const count = activeProfile.referencePhotosByArea?.[area.id]?.length || 0;
                  const isActive = activeArea === area.id;
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => {
                        setActiveArea(area.id);
                        setReplaceSlot(0);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400"
                      }`}
                    >
                      {area.label} ({count}/{MAX_REFS_PER_AREA})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  {BODY_AREAS.find((a) => a.id === activeArea)?.hint}
                </p>
                {areaPhotos.length < MAX_REFS_PER_AREA && (
                  <label className="cursor-pointer rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                    {refLoading ? "Compressing..." : "+ Add Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleAddAreaPhotos}
                      className="sr-only"
                      disabled={refLoading}
                    />
                  </label>
                )}
              </div>

              {areaPhotos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No reference photos saved for {activeArea} yet. Add up to {MAX_REFS_PER_AREA} (or upload a stand-in model/mannequin photo).
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {areaPhotos.map((src, idx) => (
                    <div key={idx} className="relative w-24">
                      <img
                        src={src}
                        alt={`${activeArea} Slot ${idx + 1}`}
                        className="h-28 w-24 rounded-xl border border-slate-200 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeAreaPhoto(idx)}
                        className="absolute right-1 top-1 rounded-full bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-red-600"
                      >
                        ✕
                      </button>
                      <p className="mt-1 text-center text-[10px] font-semibold text-slate-600">
                        Slot {idx + 1}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-indigo-900">
                    Generate a New Pose/Look with AI (Uses 1 Monthly Credit)
                  </p>
                  <select
                    value={replaceSlot}
                    onChange={(e) => setReplaceSlot(Number(e.target.value))}
                    className="rounded border border-indigo-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                  >
                    {[0, 1, 2, 3, 4].map((slotIdx) => (
                      <option key={slotIdx} value={slotIdx}>
                        {slotIdx < areaPhotos.length
                          ? `Replace Slot ${slotIdx + 1}`
                          : `Save to New Slot ${areaPhotos.length + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={posePrompt}
                    onChange={(e) => setPosePrompt(e.target.value)}
                    placeholder="Describe pose/look (e.g. relaxed standing side angle, soft outdoor light)..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={poseLoading}
                    onClick={handleGeneratePose}
                    className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {poseLoading ? "Generating..." : "Generate Pose (1 Credit)"}
                  </button>
                </div>
              </div>
            </section>

            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Default Sizes — {activeProfile.name}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Used whenever a tag photo isn&apos;t legible.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {STANDARD_CATEGORIES.map((category) => (
                  <div
                    key={category}
                    className="flex flex-col justify-between gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <label
                      htmlFor={`size-${category}`}
                      className="text-sm font-semibold text-slate-900"
                    >
                      {category}
                    </label>
                    <input
                      id={`size-${category}`}
                      type="text"
                      value={activeProfile.sizes[category] || ""}
                      onChange={(e) => updateActiveSize(category, e.target.value)}
                      placeholder={CATEGORY_PLACEHOLDERS[category] || "e.g. L"}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
                    />
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </form>

      {/* BOTTOM BACKUP / EXPORT SECTION */}
      <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-amber-900">
            Storage Mode: Local Only (Backup Recommended)
          </h2>
          <p className="text-xs text-amber-800">
            Because your items are currently saved locally on this device, moving to a phone or new computer requires downloading your backup file below and importing it on the new device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={backupLoading}
            onClick={handleExportBackup}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {backupLoading ? "Working..." : "Export Backup (.json)"}
          </button>

          <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Import Backup (.json)
            <input
              type="file"
              accept="application/json"
              onChange={handleImportBackup}
              className="sr-only"
              disabled={backupLoading}
            />
          </label>
        </div>
      </section>
    </div>
  );
}
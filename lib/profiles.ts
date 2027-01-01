import { DEFAULT_SIZES_MAP, normalizeProductType } from "@/lib/sizes";

export type BodyArea = "head" | "upper" | "lower" | "feet";

export const BODY_AREAS: { id: BodyArea; label: string; hint: string }[] = [
  { id: "head", label: "Head & Accessories", hint: "Hats, sunglasses, scarves" },
  { id: "upper", label: "Upper Body", hint: "Sweaters, shirts, polos, jackets" },
  { id: "lower", label: "Lower Body", hint: "Jeans, pants, shorts" },
  { id: "feet", label: "Feet & Footwear", hint: "Shoes, boots, sneakers" }
];

export const MAX_REFS_PER_AREA = 5;

export type AreaReferenceMap = Record<BodyArea, string[]>;

export function emptyAreaReferenceMap(): AreaReferenceMap {
  return { head: [], upper: [], lower: [], feet: [] };
}

export function getBodyAreaForItemType(itemType?: string): BodyArea {
  const cat = normalizeProductType(itemType).toLowerCase();
  if (cat.includes("foot") || cat.includes("shoe") || cat.includes("boot") || cat.includes("sneaker")) {
    return "feet";
  }
  if (cat.includes("jean") || cat.includes("pant") || cat.includes("short") || cat.includes("chino") || cat.includes("jogger")) {
    return "lower";
  }
  const raw = (itemType || "").toLowerCase();
  if (raw.includes("hat") || raw.includes("cap") || raw.includes("beanie") || raw.includes("glass") || raw.includes("scarf")) {
    return "head";
  }
  return "upper";
}

export interface DressProfile {
  id: string;
  name: string;
  sizes: Record<string, string>;
  referencePhotosByArea: AreaReferenceMap;
  // Kept for backwards compatibility with older exports
  referencePhotos?: string[];
}

const PROFILES_KEY = "closet_dress_profiles";
const ACTIVE_PROFILE_KEY = "closet_active_profile_id";

function normalizeProfile(raw: any): DressProfile {
  const areas = emptyAreaReferenceMap();
  if (raw?.referencePhotosByArea && typeof raw.referencePhotosByArea === "object") {
    for (const area of BODY_AREAS) {
      const list = raw.referencePhotosByArea[area.id];
      if (Array.isArray(list)) {
        areas[area.id] = list.filter(Boolean).slice(0, MAX_REFS_PER_AREA);
      }
    }
  } else if (Array.isArray(raw?.referencePhotos)) {
    // Migrate legacy flat list into upper body slots
    areas.upper = raw.referencePhotos.filter(Boolean).slice(0, MAX_REFS_PER_AREA);
  }

  return {
    id: raw?.id || `profile_${Date.now()}`,
    name: raw?.name || "Me (Main)",
    sizes: { ...DEFAULT_SIZES_MAP, ...(raw?.sizes || {}) },
    referencePhotosByArea: areas
  };
}

export function createDefaultProfiles(): DressProfile[] {
  let legacySizes = { ...DEFAULT_SIZES_MAP };
  const areas = emptyAreaReferenceMap();

  if (typeof window !== "undefined") {
    try {
      const rawSizes = localStorage.getItem("closet_default_sizes_map");
      if (rawSizes) legacySizes = { ...DEFAULT_SIZES_MAP, ...JSON.parse(rawSizes) };
    } catch {
      // ignore
    }
    try {
      const rawRefs = localStorage.getItem("closet_reference_photos");
      if (rawRefs) {
        const parsed = JSON.parse(rawRefs);
        if (Array.isArray(parsed)) {
          areas.upper = parsed.filter(Boolean).slice(0, MAX_REFS_PER_AREA);
        }
      }
    } catch {
      // ignore
    }
  }

  return [
    {
      id: "profile_main",
      name: "Me (Main)",
      sizes: legacySizes,
      referencePhotosByArea: areas
    }
  ];
}

export function loadProfiles(): DressProfile[] {
  if (typeof window === "undefined") return createDefaultProfiles();
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(normalizeProfile);
      }
    }
  } catch {
    // ignore
  }
  return createDefaultProfiles();
}

export function saveProfiles(profiles: DressProfile[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
}

export function loadActiveProfileId(profiles: DressProfile[]): string {
  if (typeof window === "undefined") return profiles[0]?.id || "profile_main";
  const saved = localStorage.getItem(ACTIVE_PROFILE_KEY);
  if (saved && profiles.some((p) => p.id === saved)) return saved;
  return profiles[0]?.id || "profile_main";
}

export function saveActiveProfileId(id: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACTIVE_PROFILE_KEY, id);
}

export function syncLegacyKeysFromProfile(profile: DressProfile) {
  if (typeof window === "undefined") return;
  localStorage.setItem("closet_default_sizes_map", JSON.stringify(profile.sizes));
  localStorage.setItem(
    "closet_reference_photos",
    JSON.stringify(profile.referencePhotosByArea.upper || [])
  );
}
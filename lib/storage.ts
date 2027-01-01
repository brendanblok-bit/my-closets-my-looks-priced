export type StorageProviderId =
  | "local"
  | "google_drive"
  | "onedrive"
  | "icloud"
  | "dropbox"
  | "box"
  | "app_cloud";

export interface StorageProviderOption {
  id: StorageProviderId;
  name: string;
  tagline: string;
  freeTier: string;
  requiresOAuth: boolean;
}

export const STORAGE_PROVIDERS: StorageProviderOption[] = [
  {
    id: "local",
    name: "Local / On-Device",
    tagline: "Compressed WebP files + SQLite snapshot stored right on this device.",
    freeTier: "Device storage",
    requiresOAuth: false
  },
  {
    id: "google_drive",
    name: "Google Drive",
    tagline: "Syncs compressed WebP archive & JSON snapshot to your own Drive folder.",
    freeTier: "15 GB free",
    requiresOAuth: true
  },
  {
    id: "onedrive",
    name: "Microsoft OneDrive",
    tagline: "Best for Windows and Microsoft 365 households.",
    freeTier: "5 GB free",
    requiresOAuth: true
  },
  {
    id: "icloud",
    name: "Apple iCloud Drive",
    tagline: "Syncs compressed archive files across iPhone, iPad, and Mac.",
    freeTier: "5 GB free",
    requiresOAuth: true
  },
  {
    id: "dropbox",
    name: "Dropbox",
    tagline: "Simple cross-platform folder sync for compressed images and backups.",
    freeTier: "2 GB free",
    requiresOAuth: true
  },
  {
    id: "box",
    name: "Box",
    tagline: "Structured cloud folder storage with strong access controls.",
    freeTier: "10 GB free",
    requiresOAuth: true
  },
  {
    id: "app_cloud",
    name: "App Cloud (Managed)",
    tagline: "Fast CDN-backed storage (Cloudflare R2) with zero setup.",
    freeTier: "10 GB free tier",
    requiresOAuth: false
  }
];

export const DEFAULT_CLOSETS = [
  "Primary Walk-In",
  "Primary Reach-In",
  "Entry / Coat Closet",
  "Shoe & Dressing Room",
  "Bedroom 2 (Guest)",
  "Bedroom 3 (Kids 1)",
  "Bedroom 4 (Kids 2)",
  "Linen / Seasonal Storage",
  "For Sale / Pending",
  "Borrowed"
] as const;

export type ClosetTheme =
  | "walkin"
  | "reachin"
  | "coat"
  | "shoe_room"
  | "kids"
  | "guest"
  | "linen"
  | "staging"
  | "borrowed";

export interface ClosetConfig {
  id: string;
  name: string;
  enabled: boolean;
  theme: ClosetTheme;
}

export const CLOSET_THEME_OPTIONS: { value: ClosetTheme; label: string }[] = [
  { value: "walkin", label: "Modern Walk-In" },
  { value: "reachin", label: "Built-In Reach-In" },
  { value: "coat", label: "Entry / Coat Closet" },
  { value: "shoe_room", label: "Shoe & Dressing Room" },
  { value: "kids", label: "Kids Bedroom Closet" },
  { value: "guest", label: "Guest Bedroom Closet" },
  { value: "linen", label: "Linen / Seasonal Closet" },
  { value: "staging", label: "Resale Staging Area" },
  { value: "borrowed", label: "Borrowed (Car Back Seat)" }
];

export const DEFAULT_CLOSET_CONFIGS: ClosetConfig[] = [
  { id: "primary_walkin", name: "Primary Walk-In", enabled: true, theme: "walkin" },
  { id: "primary_reachin", name: "Primary Reach-In", enabled: true, theme: "reachin" },
  { id: "entry_coat", name: "Entry / Coat Closet", enabled: true, theme: "coat" },
  { id: "shoe_room", name: "Shoe & Dressing Room", enabled: true, theme: "shoe_room" },
  { id: "guest_bed", name: "Bedroom 2 (Guest)", enabled: true, theme: "guest" },
  { id: "kids_1", name: "Bedroom 3 (Kids 1)", enabled: true, theme: "kids" },
  { id: "kids_2", name: "Bedroom 4 (Kids 2)", enabled: true, theme: "kids" },
  { id: "linen_seasonal", name: "Linen / Seasonal Storage", enabled: true, theme: "linen" },
  { id: "for_sale", name: "For Sale / Pending", enabled: true, theme: "staging" },
  { id: "borrowed", name: "Borrowed", enabled: true, theme: "borrowed" }
];

const CLOSET_CONFIG_KEY = "closet_pricer_closet_configs_v4";
const DEFAULT_CLOSET_VIEW_KEY = "closet_pricer_default_closet_v2";

export interface StorageSettings {
  provider: StorageProviderId;
  folderName: string;
  connected: boolean;
}

const DEFAULT_STORAGE_SETTINGS: StorageSettings = {
  provider: "local",
  folderName: "MCMLP Archive",
  connected: true
};

export function loadStorageSettings(): StorageSettings {
  if (typeof window === "undefined") return { ...DEFAULT_STORAGE_SETTINGS };
  try {
    const raw = localStorage.getItem("closet_storage_settings");
    if (raw) {
      return { ...DEFAULT_STORAGE_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore malformed storage
  }
  return { ...DEFAULT_STORAGE_SETTINGS };
}

export function saveStorageSettings(settings: StorageSettings) {
  if (typeof window === "undefined") return;
  localStorage.setItem("closet_storage_settings", JSON.stringify(settings));
}

export function loadCustomClosets(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_CLOSETS];
  try {
    const raw = localStorage.getItem("closet_custom_closets");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return Array.from(new Set([...DEFAULT_CLOSETS, ...parsed]));
      }
    }
  } catch {
    // ignore
  }
  return [...DEFAULT_CLOSETS];
}

export function saveCustomClosets(closets: string[]) {
  if (typeof window === "undefined") return;
  const unique = Array.from(new Set(closets.map((c) => c.trim()).filter(Boolean)));
  localStorage.setItem("closet_custom_closets", JSON.stringify(unique));
}

export function loadClosetConfigs(): ClosetConfig[] {
  if (typeof window === "undefined") return DEFAULT_CLOSET_CONFIGS;
  try {
    const raw = localStorage.getItem(CLOSET_CONFIG_KEY);
    if (!raw) return DEFAULT_CLOSET_CONFIGS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_CLOSET_CONFIGS;
    }
    return parsed.map((c: any, idx: number) => ({
      id: c.id || `closet_${idx}_${String(c.name || "room").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
      name: String(c.name || "").trim() || `Closet ${idx + 1}`,
      enabled: Boolean(c.enabled),
      theme: (c.theme || "walkin") as ClosetTheme
    }));
  } catch {
    return DEFAULT_CLOSET_CONFIGS;
  }
}

export function saveClosetConfigs(configs: ClosetConfig[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CLOSET_CONFIG_KEY, JSON.stringify(configs));
}

export function loadDefaultCloset(): string {
  if (typeof window === "undefined") return "All Closets";
  try {
    return localStorage.getItem(DEFAULT_CLOSET_VIEW_KEY) || "All Closets";
  } catch {
    return "All Closets";
  }
}

export function saveDefaultCloset(nameOrAll: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(DEFAULT_CLOSET_VIEW_KEY, nameOrAll);
}
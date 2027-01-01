export const STANDARD_CATEGORIES = [
    "Sweaters",
    "Sweatshirts & Hoodies",
    "Jeans",
    "Pants",
    "Shorts",
    "T-Shirts",
    "Polos",
    "Shirts",
    "Outerwear",
    "Footwear",
    "Other"
  ] as const;
  
  export const DEFAULT_SIZES_MAP: Record<string, string> = {
    Sweaters: "L",
    "Sweatshirts & Hoodies": "L",
    Jeans: "34x32",
    Pants: "34x32",
    Shorts: "34",
    "T-Shirts": "L",
    Polos: "L",
    Shirts: "L",
    Outerwear: "L",
    Footwear: "11",
    Other: "L"
  };
  
  export const CATEGORY_PLACEHOLDERS: Record<string, string> = {
    Sweaters: "e.g. L, XL",
    "Sweatshirts & Hoodies": "e.g. L, XL",
    Jeans: "e.g. 34x32",
    Pants: "e.g. 34x32, 36x30",
    Shorts: "e.g. 34, L",
    "T-Shirts": "e.g. L, XL",
    Polos: "e.g. L, XL",
    Shirts: "e.g. L, 16.5 34/35",
    Outerwear: "e.g. L, 42R",
    Footwear: "e.g. 11, 10.5",
    Other: "e.g. L, One Size"
  };
  
  export function normalizeProductType(raw?: string): string {
    const s = (raw || "").trim().toLowerCase();
    if (!s) return "Other";
    const exact = STANDARD_CATEGORIES.find((c) => c.toLowerCase() === s);
    if (exact) return exact;
    if (s.includes("sweater") || s.includes("pullover") || s.includes("knit")) return "Sweaters";
    if (s.includes("sweatshirt") || s.includes("hoodie") || s.includes("fleece")) return "Sweatshirts & Hoodies";
    if (s.includes("jean") || s.includes("denim")) return "Jeans";
    if (s.includes("pant") || s.includes("chino") || s.includes("slack") || s.includes("jogger")) return "Pants";
    if (s.includes("short")) return "Shorts";
    if (s.includes("t-shirt") || s.includes("tee")) return "T-Shirts";
    if (s.includes("polo")) return "Polos";
    if (s.includes("shirt") || s.includes("button")) return "Shirts";
    if (s.includes("jacket") || s.includes("coat") || s.includes("vest")) return "Outerwear";
    if (s.includes("shoe") || s.includes("boot") || s.includes("sneaker")) return "Footwear";
    return s
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  
  export function loadDefaultSizes(): Record<string, string> {
    if (typeof window === "undefined") return { ...DEFAULT_SIZES_MAP };
    try {
      const raw = localStorage.getItem("closet_default_sizes_map");
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_SIZES_MAP, ...parsed };
      }
      const legacy = localStorage.getItem("closet_default_size");
      if (legacy) {
        return { ...DEFAULT_SIZES_MAP, Other: legacy, Sweaters: legacy, "T-Shirts": legacy, Polos: legacy, Shirts: legacy, Outerwear: legacy, "Sweatshirts & Hoodies": legacy };
      }
    } catch {
      // ignore malformed storage
    }
    return { ...DEFAULT_SIZES_MAP };
  }
  
  export function saveDefaultSizes(map: Record<string, string>) {
    if (typeof window === "undefined") return;
    localStorage.setItem("closet_default_sizes_map", JSON.stringify(map));
  }
  
  export function getDefaultSizeForType(
    itemType: string | undefined,
    sizesMap: Record<string, string>
  ): string {
    const category = normalizeProductType(itemType);
    return sizesMap[category] || sizesMap["Other"] || DEFAULT_SIZES_MAP[category] || "L";
  }
  
  export function resolveDisplaySize(
    rawSize: string | undefined,
    itemType: string | undefined,
    sizesMap: Record<string, string>
  ): string {
    const val = (rawSize || "").trim();
    if (!val || ["unknown", "?", "n/a", "none", "null"].includes(val.toLowerCase())) {
      return getDefaultSizeForType(itemType, sizesMap);
    }
    return val;
  }
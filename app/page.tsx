"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { calculatePayouts } from "@/lib/fees";
import {
  STANDARD_CATEGORIES,
  DEFAULT_SIZES_MAP,
  normalizeProductType,
  loadDefaultSizes,
  resolveDisplaySize
} from "@/lib/sizes";
import {
  ClosetConfig,
  ClosetTheme,
  loadClosetConfigs,
  loadDefaultCloset
} from "@/lib/storage";
import {
  loadProfiles,
  loadActiveProfileId,
  getBodyAreaForItemType
} from "@/lib/profiles";

type DragPayload =
  | { type: "item"; id: string; sourceCategory: string }
  | { type: "group"; sourceCategory: string };

interface Hotspot {
  category: string;
  label: string;
  top: string;
  left: string;
}

const PROFILE_MODEL_FIT_KEY = "closet_pricer_profile_model_fit_v1";

const LISTING_SITES = [
  "eBay",
  "Poshmark",
  "Depop",
  "Mercari",
  "Facebook Marketplace",
  "Grailed",
  "Vinted",
  "Other"
];

const CLOSET_VISUALS: Record<
  ClosetTheme,
  { label: string; image: string; hotspots: Hotspot[] }
> = {
  walkin: {
    label: "Walk-In Closet",
    image: "/closets/walkin.jpeg",
    hotspots: [
      { category: "Shirts", label: "Shirts", top: "36%", left: "16%" },
      { category: "Jackets & Coats", label: "Jackets & Coats", top: "38%", left: "32%" },
      { category: "Pants", label: "Pants", top: "68%", left: "18%" },
      { category: "Accessories", label: "Accessories", top: "59%", left: "46%" },
      { category: "Footwear", label: "Footwear", top: "52%", left: "61%" },
      { category: "Sweaters", label: "Sweaters", top: "48%", left: "86%" },
      { category: "Jeans", label: "Jeans", top: "82%", left: "86%" }
    ]
  },
  reachin: {
    label: "Built-In Reach-In",
    image: "/closets/reachin.jpeg",
    hotspots: [
      { category: "Accessories", label: "Accessories", top: "34%", left: "24%" },
      { category: "Footwear", label: "Footwear", top: "74%", left: "24%" },
      { category: "Shirts", label: "Shirts", top: "42%", left: "41%" },
      { category: "Pants", label: "Pants", top: "72%", left: "41%" },
      { category: "Sweaters", label: "Sweaters", top: "42%", left: "58%" },
      { category: "Jeans", label: "Jeans", top: "82%", left: "58%" },
      { category: "Hats & Headwear", label: "Hats & Headwear", top: "31%", left: "73%" },
      { category: "Jackets & Coats", label: "Jackets & Coats", top: "56%", left: "73%" }
    ]
  },
  coat: {
    label: "Entry / Coat Closet",
    image: "/closets/coat.jpeg",
    hotspots: [
      { category: "Jackets & Coats", label: "Jackets & Coats", top: "32%", left: "45%" },
      { category: "Shirts", label: "Shirts", top: "62%", left: "47%" },
      { category: "Hats & Headwear", label: "Hats & Headwear", top: "34%", left: "61%" },
      { category: "Accessories", label: "Accessories", top: "60%", left: "61%" },
      { category: "Footwear", label: "Footwear", top: "88%", left: "50%" }
    ]
  },
  shoe_room: {
    label: "Shoe & Dressing Room",
    image: "/closets/shoe-room.jpeg",
    hotspots: [
      { category: "Accessories", label: "Dresser & Acc.", top: "72%", left: "18%" },
      { category: "Footwear", label: "Shoes & Boots", top: "48%", left: "51%" },
      { category: "Jackets & Coats", label: "Jackets & Coats", top: "48%", left: "82%" },
      { category: "Sweaters", label: "Sweaters", top: "24%", left: "72%" }
    ]
  },
  kids: {
    label: "Kids Bedroom Closet",
    image: "/closets/kids.jpeg",
    hotspots: [
      { category: "Jackets & Coats", label: "Jackets & Hoodies", top: "30%", left: "58%" },
      { category: "Shirts", label: "Shirts", top: "60%", left: "43%" },
      { category: "Sweaters", label: "Folded Sweaters", top: "40%", left: "34%" },
      { category: "Jeans", label: "Jeans", top: "60%", left: "66%" },
      { category: "Footwear", label: "Shoes & Boots", top: "88%", left: "50%" },
      { category: "Accessories", label: "Storage Bins", top: "18%", left: "40%" }
    ]
  },
  guest: {
    label: "Guest Bedroom Closet",
    image: "/closets/guest.jpeg",
    hotspots: [
      { category: "Shirts", label: "Hanging Shirts", top: "42%", left: "44%" },
      { category: "Jackets & Coats", label: "Spare Jacket", top: "44%", left: "58%" },
      { category: "Sweaters", label: "Top Shelf", top: "21%", left: "50%" },
      { category: "Accessories", label: "Luggage & Linens", top: "78%", left: "59%" },
      { category: "Footwear", label: "Slippers", top: "89%", left: "53%" }
    ]
  },
  linen: {
    label: "Linen / Seasonal Closet",
    image: "/closets/linen.jpeg",
    hotspots: [
      { category: "Accessories", label: "Seasonal Baskets", top: "16%", left: "46%" },
      { category: "Hats & Headwear", label: "Winter Gear", top: "30%", left: "46%" },
      { category: "Sweaters", label: "Blankets & Knits", top: "62%", left: "50%" }
    ]
  },
  staging: {
    label: "Resale Staging Area",
    image: "/closets/staging.jpeg",
    hotspots: [
      { category: "Footwear", label: "Shoe Rack", top: "80%", left: "14%" },
      { category: "Jackets & Coats", label: "Jackets & Coats", top: "40%", left: "36%" },
      { category: "Shirts", label: "Hanging Shirts", top: "42%", left: "52%" },
      { category: "Sweaters", label: "Folded Table", top: "55%", left: "68%" },
      { category: "Accessories", label: "Shipping & Mailers", top: "56%", left: "84%" }
    ]
  },
  borrowed: {
    label: "Borrowed (Car Back Seat)",
    image: "/closets/borrowed.jpeg",
    hotspots: [
      { category: "Sweaters", label: "Borrowed Sweaters", top: "62%", left: "49%" },
      { category: "Jackets & Coats", label: "Borrowed Jackets", top: "78%", left: "45%" },
      { category: "Accessories", label: "Borrowed Bag", top: "68%", left: "61%" },
      { category: "Footwear", label: "Borrowed Shoes", top: "92%", left: "67%" }
    ]
  }
};

const STATUS_LABELS: Record<string, string> = {
  all: "All",
  draft: "In closet",
  listed: "Listed",
  borrowed: "Borrowed",
  sold: "Sold"
};

function formatStatus(status: string): string {
  return STATUS_LABELS[status] || status;
}

function parseArray(raw: any): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function formatMoney(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  });
}

function DashboardContent() {
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") === "inventory" ? "inventory" : "closet";

  const [closetConfigs, setClosetConfigs] = useState<ClosetConfig[]>([]);
  const [selectedClosetView, setSelectedClosetView] = useState<string>("All Closets");
  const [selectedZoneCategory, setSelectedZoneCategory] = useState<string | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [sectionSaved, setSectionSaved] = useState<string | null>(null);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [borrowedBy, setBorrowedBy] = useState<Record<string, string>>({});
  const [listedSites, setListedSites] = useState<Record<string, string[]>>({});
  const [openSitesItemId, setOpenSitesItemId] = useState<string | null>(null);
  const [priceInfoItemId, setPriceInfoItemId] = useState<string | null>(null);

  const [items, setItems] = useState<any[]>([]);
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterCloset, setFilterCloset] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sizesMap, setSizesMap] = useState<Record<string, string>>({
    ...DEFAULT_SIZES_MAP
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dragOverCategory, setDragOverCategory] = useState<string | null>(null);
  const [keywordInputs, setKeywordInputs] = useState<Record<string, string>>({});
  const [tryOnLoadingId, setTryOnLoadingId] = useState<string | null>(null);
  const [pricingLoadingId, setPricingLoadingId] = useState<string | null>(null);
  const [tryOnPromptOpenId, setTryOnPromptOpenId] = useState<string | null>(null);
  const [tryOnPrompts, setTryOnPrompts] = useState<Record<string, string>>({});
  const [tryOnError, setTryOnError] = useState<string | null>(null);
  const [missingRefModalItem, setMissingRefModalItem] = useState<any | null>(null);
  const [missingRefPrompt, setMissingRefPrompt] = useState("");
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);
  const [modalItem, setModalItem] = useState<any | null>(null);
  const [activePhotoUrl, setActivePhotoUrl] = useState<string | null>(null);

  async function loadItems() {
    const res = await fetch("/api/items");
    const data = await res.json();
    const list = Array.isArray(data) ? data : [];
    setItems(list);
    const kwMap: Record<string, string> = {};
    const borrowedMap: Record<string, string> = {};
    const sitesMap: Record<string, string[]> = {};
    list.forEach((item: any) => {
      kwMap[item.id] = parseArray(item.keywords ?? item.keywords_json).join(", ");
      borrowedMap[item.id] = item.borrowed_by || "";
      sitesMap[item.id] = parseArray(item.listing_sites ?? item.listing_sites_json);
    });
    setKeywordInputs(kwMap);
    setBorrowedBy(borrowedMap);
    setListedSites(sitesMap);
    return list;
  }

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
    loadItems();
    loadCredits();
    setSizesMap(loadDefaultSizes());
    const configs = loadClosetConfigs();
    setClosetConfigs(configs);
    const enabled = configs.filter((c) => c.enabled);
    const savedDefault = loadDefaultCloset();
    if (savedDefault === "All Closets") {
      setSelectedClosetView("All Closets");
    } else if (enabled.length > 0) {
      const match = enabled.find((c) => c.name === savedDefault);
      setSelectedClosetView(match ? match.name : "All Closets");
    }
  }, []);

  function updateBorrowedByLocal(itemId: string, personName: string) {
    setBorrowedBy((prev) => ({ ...prev, [itemId]: personName }));
  }

  async function saveBorrowedBy(itemId: string, personName?: string) {
    const value = personName !== undefined ? personName : borrowedBy[itemId] || "";
    await fetch(`/api/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ borrowed_by: value })
    });
    if (modalItem?.id === itemId) {
      setModalItem((prev: any) => (prev ? { ...prev, borrowed_by: value } : prev));
    }
  }

  async function toggleListingSite(itemId: string, site: string) {
    const current = listedSites[itemId] || [];
    const exists = current.includes(site);
    const nextList = exists
      ? current.filter((s) => s !== site)
      : [...current, site];

    setListedSites((prev) => ({ ...prev, [itemId]: nextList }));

    await fetch(`/api/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listing_sites: nextList })
    });
  }

  const enabledConfigs = useMemo(() => {
    const enabled = closetConfigs.filter((c) => c.enabled);
    return enabled.length > 0 ? enabled : closetConfigs;
  }, [closetConfigs]);

  const enabledClosetNames = useMemo(
    () => enabledConfigs.map((c) => c.name),
    [enabledConfigs]
  );

  const activeTheme: ClosetTheme = useMemo(() => {
    const match = closetConfigs.find((c) => c.name === selectedClosetView);
    if (match) return match.theme;
    return enabledConfigs[0]?.theme || "walkin";
  }, [closetConfigs, enabledConfigs, selectedClosetView]);

  function getItemsForCloset(closetName: string) {
    const match = closetConfigs.find((c) => c.name === closetName);
    if (match?.theme === "borrowed") {
      return items.filter(
        (it) => it.status === "borrowed" || it.closet === closetName
      );
    }
    return items.filter((it) => (it.closet || "Primary Walk-In") === closetName);
  }

  function toggleCategoryExpand(category: string) {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: !prev[category]
    }));
  }

  function openItemModal(item: any, initialUrl?: string | null) {
    setModalItem(item);
    setPriceInfoItemId(null);
    const firstPhoto =
      initialUrl ||
      item.ai_model_photo ||
      item.front_photo ||
      item.tag_photo ||
      item.flaw_photo ||
      null;
    setActivePhotoUrl(firstPhoto);
  }

  async function updateStatus(id: string, status: string) {
    await fetch(`/api/items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status })
    });
    const list = await loadItems();
    if (modalItem?.id === id) {
      const refreshed = list.find((it: any) => it.id === id);
      if (refreshed) setModalItem(refreshed);
    }
  }

  async function updateCloset(id: string, closet: string) {
    await fetch(`/api/items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ closet })
    });
    const list = await loadItems();
    if (modalItem?.id === id) {
      const refreshed = list.find((it: any) => it.id === id);
      if (refreshed) setModalItem(refreshed);
    }
  }

  async function saveKeywords(id: string) {
    await fetch(`/api/items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keywords: keywordInputs[id] || "" })
    });
    loadItems();
  }

  async function saveSectionChanges(category: string) {
    const sectionItems = groupedByProduct[category] || [];
    if (sectionItems.length === 0) return;
    setSavingSection(category);
    try {
      await Promise.all(
        sectionItems.map((it) =>
          fetch(`/api/items/${it.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: it.status,
              closet: it.closet || "Primary Walk-In",
              keywords: keywordInputs[it.id] || "",
              borrowed_by: borrowedBy[it.id] || "",
              listing_sites: listedSites[it.id] || []
            })
          })
        )
      );
      await loadItems();
      setSectionSaved(category);
      setTimeout(() => setSectionSaved(null), 2500);
    } finally {
      setSavingSection(null);
    }
  }

  function getActiveModelFit(profileId: string): string {
    try {
      const raw = localStorage.getItem(PROFILE_MODEL_FIT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed[profileId]) return parsed[profileId];
      }
    } catch {
      // ignore
    }
    return "neutral";
  }

  async function generateLook(
    item: any,
    customPrompt?: string,
    allowFallbackWithoutRef = false
  ) {
    setTryOnError(null);
    const area = getBodyAreaForItemType(item.attributes?.item_type);
    const profiles = loadProfiles();
    const activeId = loadActiveProfileId(profiles);
    const activeProfile = profiles.find((p) => p.id === activeId) || profiles[0];
    const areaPhotos = activeProfile?.referencePhotosByArea?.[area] || [];
    const modelFit = getActiveModelFit(activeProfile?.id || "profile_main");

    if (areaPhotos.length === 0 && !allowFallbackWithoutRef) {
      setMissingRefPrompt(customPrompt || "");
      setMissingRefModalItem(item);
      return;
    }

    const currentIdx = item.try_on_count > 0 ? item.try_on_ref_index || 0 : -1;
    const nextIdx = areaPhotos.length > 0 ? (currentIdx + 1) % areaPhotos.length : 0;
    const chosenRef = areaPhotos.length > 0 ? areaPhotos[nextIdx] : null;

    setTryOnLoadingId(item.id);
    setMissingRefModalItem(null);
    try {
      const res = await fetch("/api/try-on", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: item.id,
          referencePhotoDataUrl: chosenRef,
          refIndex: nextIdx,
          area,
          modelFit,
          customPrompt: customPrompt || ""
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setTryOnError(data.error || "Failed to generate try-on photo.");
      } else {
        setCreditsRemaining(data.credits_remaining);
        setTryOnPromptOpenId(null);
        const list = await loadItems();
        const refreshed = list.find((it: any) => it.id === item.id) || {
          ...item,
          ai_model_photo: data.ai_model_photo,
          try_on_ref_index: data.try_on_ref_index
        };
        openItemModal(refreshed, data.ai_model_photo);
      }
    } catch {
      setTryOnError("Network error while generating try-on look.");
    } finally {
      setTryOnLoadingId(null);
    }
  }

  async function refreshPrice(item: any) {
    setTryOnError(null);
    setPricingLoadingId(item.id);
    try {
      const res = await fetch("/api/refresh-price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id })
      });
      const data = await res.json();
      if (!res.ok) {
        setTryOnError(data.error || "Failed to refresh pricing.");
      } else {
        setCreditsRemaining(data.credits_remaining);
        const list = await loadItems();
        if (modalItem?.id === item.id) {
          const refreshed = list.find((it: any) => it.id === item.id);
          if (refreshed) setModalItem(refreshed);
        }
      }
    } catch {
      setTryOnError("Network error while refreshing pricing.");
    } finally {
      setPricingLoadingId(null);
    }
  }

  async function moveSingleItem(id: string, targetCategory: string) {
    if (!targetCategory) return;
    await fetch(`/api/items/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_type: targetCategory })
    });
    loadItems();
  }

  async function bulkMoveItems(ids: string[], targetCategory: string) {
    if (ids.length === 0 || !targetCategory) return;
    await fetch("/api/items/bulk-move", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, item_type: targetCategory })
    });
    setSelectedIds([]);
    loadItems();
  }

  async function mergeCategoryInto(sourceCategory: string, targetCategory: string) {
    if (!targetCategory || sourceCategory === targetCategory) return;
    const ids = groupedByProduct[sourceCategory]?.map((i) => i.id) || [];
    if (ids.length === 0) return;
    if (!confirm(`Merge all ${ids.length} item(s) from "${sourceCategory}" into "${targetCategory}"?`)) {
      return;
    }
    await bulkMoveItems(ids, targetCategory);
  }

  async function deleteSingle(id: string) {
    if (!confirm("Delete this item from your inventory?")) return;
    await fetch(`/api/items/${id}`, { method: "DELETE" });
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    if (modalItem?.id === id) setModalItem(null);
    loadItems();
  }

  async function deleteSelected() {
    if (selectedIds.length === 0) return;
    if (!confirm(`Delete ${selectedIds.length} selected item(s)?`)) return;
    await fetch("/api/items/bulk-delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selectedIds })
    });
    setSelectedIds([]);
    loadItems();
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleItemDragStart(
    e: React.DragEvent,
    id: string,
    sourceCategory: string
  ) {
    const payload: DragPayload = { type: "item", id, sourceCategory };
    setDragging(payload);
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
  }

  function handleGroupDragStart(e: React.DragEvent, sourceCategory: string) {
    const payload: DragPayload = { type: "group", sourceCategory };
    setDragging(payload);
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragEnd() {
    setDragging(null);
    setDragOverCategory(null);
  }

  function handleCategoryDragOver(e: React.DragEvent, targetCategory: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverCategory !== targetCategory) {
      setDragOverCategory(targetCategory);
    }
  }

  async function handleCategoryDrop(e: React.DragEvent, targetCategory: string) {
    e.preventDefault();
    setDragOverCategory(null);

    let payload = dragging;
    if (!payload) {
      try {
        payload = JSON.parse(e.dataTransfer.getData("application/json"));
      } catch {
        return;
      }
    }
    setDragging(null);
    if (!payload) return;

    if (payload.type === "item") {
      if (payload.sourceCategory !== targetCategory) {
        await moveSingleItem(payload.id, targetCategory);
      }
    } else if (payload.type === "group") {
      if (payload.sourceCategory !== targetCategory) {
        await mergeCategoryInto(payload.sourceCategory, targetCategory);
      }
    }
  }

  const closetViewItems = useMemo(() => {
    if (selectedClosetView === "All Closets") return items;
    return getItemsForCloset(selectedClosetView);
  }, [items, selectedClosetView, closetConfigs]);

  const closetItemsByCategory = useMemo(() => {
    const acc: Record<string, any[]> = {};
    closetViewItems.forEach((item) => {
      const cat = normalizeProductType(item.attributes?.item_type);
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(item);
    });
    return acc;
  }, [closetViewItems]);

  const analytics = useMemo(() => {
    let totalRetail = 0;
    let totalUsed = 0;
    let totalBestNet = 0;
    let inClosetCount = 0;
    let listedCount = 0;
    let borrowedCount = 0;
    let soldCount = 0;

    items.forEach((it) => {
      const retail = Number(it.pricing?.retail_msrp || 0);
      const median = Number(it.pricing?.estimated_used_median || 0);
      totalRetail += retail;
      totalUsed += median;
      const payouts = calculatePayouts(
        median,
        Number((median * 0.65).toFixed(2)),
        it.attributes?.shipping_tier || "poly_mailer"
      );
      totalBestNet += Number(payouts[0]?.estimated_net_payout || 0);

      if (it.status === "listed") listedCount += 1;
      else if (it.status === "borrowed") borrowedCount += 1;
      else if (it.status === "sold") soldCount += 1;
      else inClosetCount += 1;
    });

    return {
      totalItems: items.length,
      totalRetail,
      totalUsed,
      totalBestNet,
      inClosetCount,
      listedCount,
      borrowedCount,
      soldCount
    };
  }, [items]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visible = items.filter((item) => {
    if (filterStatus !== "all" && item.status !== filterStatus) return false;
    const itemCloset = item.closet || "Primary Walk-In";
    if (filterCloset !== "all" && itemCloset !== filterCloset) return false;

    if (normalizedQuery) {
      const kws = parseArray(item.keywords ?? item.keywords_json).join(" ");
      const borrower = borrowedBy[item.id] || "";
      const sites = (listedSites[item.id] || []).join(" ");
      const haystack = [
        item.attributes?.brand,
        item.attributes?.item_type,
        item.attributes?.sub_category,
        item.attributes?.color,
        item.attributes?.material,
        item.attributes?.size,
        itemCloset,
        borrower,
        sites,
        kws
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });

  const groupedByProduct = visible.reduce((acc: Record<string, any[]>, item) => {
    const category = normalizeProductType(item.attributes?.item_type);
    if (!acc[category]) acc[category] = [];
    acc[category].push(item);
    return acc;
  }, {});

  const sortedCategories = Object.keys(groupedByProduct).sort((a, b) =>
    a.localeCompare(b)
  );

  const allCategoryChoices = Array.from(
    new Set([...STANDARD_CATEGORIES, ...Object.keys(closetItemsByCategory)])
  ).sort((a, b) => a.localeCompare(b));

  const allVisibleSelected =
    visible.length > 0 && visible.every((item) => selectedIds.includes(item.id));

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visible.map((item) => item.id));
    }
  }

  function expandAll() {
    const next: Record<string, boolean> = {};
    sortedCategories.forEach((c) => {
      next[c] = true;
    });
    setExpandedCategories(next);
  }

  function collapseAll() {
    setExpandedCategories({});
  }

  const bundleCount = items.filter(
    (i) => (i.pricing?.estimated_used_median || 0) < 18 && i.status !== "sold"
  ).length;

  const modalPhotos = useMemo(() => {
    if (!modalItem) return [];
    const list: { label: string; url: string }[] = [];
    if (modalItem.ai_model_photo) {
      list.push({ label: "AI Look", url: modalItem.ai_model_photo });
    }
    if (modalItem.front_photo) {
      list.push({ label: "Front", url: modalItem.front_photo });
    }
    if (modalItem.tag_photo) {
      list.push({ label: "Tag", url: modalItem.tag_photo });
    }
    if (modalItem.flaw_photo) {
      list.push({ label: "Flaw", url: modalItem.flaw_photo });
    }
    return list;
  }, [modalItem]);

  const zoneItems = useMemo(() => {
    if (!selectedZoneCategory) return [];
    return closetItemsByCategory[selectedZoneCategory] || [];
  }, [selectedZoneCategory, closetItemsByCategory]);

  const activeVisual = CLOSET_VISUALS[activeTheme];
  const activeHotspots = activeVisual.hotspots.filter(
    (spot) => (closetItemsByCategory[spot.category]?.length || 0) > 0
  );

  function renderPriceBreakdown(item: any) {
    const median = item.pricing?.estimated_used_median || 0;
    const payouts = calculatePayouts(
      median,
      Number((median * 0.65).toFixed(2)),
      item.attributes?.shipping_tier || "poly_mailer"
    );
    return (
      <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 text-[11px] text-slate-700 shadow-sm">
        <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 pb-1">
          <span className="font-bold text-slate-900">Price Lookup Details</span>
          <button
            type="button"
            onClick={() => setPriceInfoItemId(null)}
            className="text-slate-400 hover:text-slate-700"
          >
            ✕
          </button>
        </div>
        <p className="text-slate-600">
          <strong>Sources:</strong>{" "}
          {item.pricing_sources || "AI estimate based on brand, category & condition"}
        </p>
        {item.priced_at && (
          <p className="mt-0.5 text-slate-500">
            <strong>Last checked:</strong>{" "}
            {new Date(item.priced_at).toLocaleDateString()}
          </p>
        )}
        <div className="mt-2 space-y-1 border-t border-slate-100 pt-1.5">
          <p className="font-semibold text-slate-800">Est. Net Payout by Site:</p>
          {payouts.map((p: any) => (
            <div key={p.platform} className="flex items-center justify-between">
              <span className="capitalize">{p.platform.replace("_", " ")}</span>
              <span className="font-semibold text-emerald-700">
                ${p.estimated_net_payout}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/logo.svg"
            alt="MCMLP Logo"
            className="h-10 w-10 shrink-0 rounded-xl shadow-sm"
          />
          <div>
            {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeTab === "closet" ? selectedClosetView : "Inventory & Analytics"}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {items.length} total items · {bundleCount} flagged for local bundles
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">

        </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {creditsRemaining !== null && (
            <Link
              href="/pricing"
              className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              {creditsRemaining} AI credits left
            </Link>
          )}

          {activeTab === "closet" && enabledClosetNames.length > 0 && (
            <select
              value={selectedClosetView}
              onChange={(e) => setSelectedClosetView(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-sm"
              aria-label="Choose which closet to browse"
            >
              <option value="All Closets">All Closets (Grid)</option>
              {enabledClosetNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {tryOnError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          <span>{tryOnError}</span>
          <button
            onClick={() => setTryOnError(null)}
            className="text-red-800 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ==================== TAB 1A: ALL CLOSETS GALLERY GRID ==================== */}
      {activeTab === "closet" && selectedClosetView === "All Closets" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {enabledConfigs.map((cfg) => {
            const visual = CLOSET_VISUALS[cfg.theme] || CLOSET_VISUALS.walkin;
            const count = getItemsForCloset(cfg.name).length;
            return (
              <button
                key={cfg.id}
                type="button"
                onClick={() => setSelectedClosetView(cfg.name)}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-900 hover:shadow-md"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-800">
                  <img
                    src={visual.image}
                    alt={cfg.name}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                  <span className="absolute bottom-2.5 right-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-slate-900 shadow">
                    {count} {count === 1 ? "item" : "items"}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="truncate text-sm font-bold text-slate-900">
                    {cfg.name}
                  </span>
                  <span className="text-xs font-medium text-slate-400 group-hover:text-slate-900">
                    Open →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* ==================== TAB 1B: SINGLE CLOSET PHOTO VIEW ==================== */}
      {activeTab === "closet" && selectedClosetView !== "All Closets" && (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 shadow-lg">
          <div className="relative aspect-[16/9] w-full bg-slate-800">
            <img
              src={activeVisual.image}
              alt={activeVisual.label}
              className="h-full w-full object-cover"
            />

            <div className="pointer-events-none absolute inset-0 bg-slate-950/15" />

            <button
              type="button"
              onClick={() => setSelectedClosetView("All Closets")}
              className="absolute left-3 top-3 z-20 rounded-full border border-white/60 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-slate-900"
            >
              ← All Closets
            </button>

            {activeHotspots.map((spot) => {
              const count = closetItemsByCategory[spot.category]?.length || 0;
              return (
                <button
                  key={`${activeTheme}-${spot.category}-${spot.label}`}
                  type="button"
                  onClick={() => setSelectedZoneCategory(spot.category)}
                  style={{ top: spot.top, left: spot.left }}
                  className="absolute z-10 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 rounded-full border border-white/80 bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white shadow-lg backdrop-blur-sm transition hover:scale-105 hover:bg-slate-900 active:scale-95"
                >
                  <span>{spot.label}</span>
                  <span className="rounded-full bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-900">
                    {count}
                  </span>
                </button>
              );
            })}

            {activeHotspots.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center p-4">
                <div className="rounded-2xl border border-white/20 bg-slate-900/75 px-5 py-3 text-center text-xs text-white backdrop-blur-md">
                  No items assigned to{" "}
                  <strong>{selectedClosetView}</strong> yet. View{" "}
                  <button
                    type="button"
                    onClick={() => setSelectedClosetView("All Closets")}
                    className="font-bold underline"
                  >
                    All Closets
                  </button>{" "}
                  or assign items in{" "}
                  <Link href="/?tab=inventory" className="font-bold underline">
                    Inventory
                  </Link>.
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2.5 text-[11px] text-slate-500">
            <span>
              Only categories with items appear on the room photo. Rename closets, change room looks, or set your default in{" "}
              <Link href="/settings" className="font-semibold text-slate-700 underline">
                Settings
              </Link>.
            </span>
            <Link
              href="/bulk"
              className="font-semibold text-indigo-600 hover:underline"
            >
              + Import Photos
            </Link>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: INVENTORY & ANALYTICS ==================== */}
      {activeTab === "inventory" && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Total Items
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {analytics.totalItems}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {analytics.inClosetCount} in closet · {analytics.listedCount} listed · {analytics.borrowedCount} borrowed · {analytics.soldCount} sold
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Est. Retail Value
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatMoney(analytics.totalRetail)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Combined MSRP estimate
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Est. Resale Value
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatMoney(analytics.totalUsed)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Used market median total
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                Est. Best Net Payout
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                {formatMoney(analytics.totalBestNet)}
              </p>
              <p className="mt-1 text-[11px] text-emerald-700">
                After typical platform fees
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="mr-2 flex gap-1 rounded-lg bg-slate-100 p-1">
                {["all", "draft", "listed", "borrowed", "sold"].map((s) => (
                  <button
                    key={s}
                    onClick={() => setFilterStatus(s)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      filterStatus === s
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {formatStatus(s)}
                  </button>
                ))}
              </div>

              <select
                value={filterCloset}
                onChange={(e) => setFilterCloset(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                <option value="all">All Closets</option>
                {enabledClosetNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search brand, color, closet, site..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none sm:w-64"
            />
          </div>

          {visible.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Select all ({visible.length})
                </label>
                <button
                  type="button"
                  onClick={expandAll}
                  className="font-medium text-slate-600 underline hover:text-slate-900"
                >
                  Expand all
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="font-medium text-slate-600 underline hover:text-slate-900"
                >
                  Collapse all
                </button>
              </div>

              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        bulkMoveItems(selectedIds, e.target.value);
                        e.target.value = "";
                      }
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700"
                  >
                    <option value="">Move selected to...</option>
                    {allCategoryChoices.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => setSelectedIds([])}
                    className="rounded-lg border border-slate-300 px-3 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Clear
                  </button>
                  <button
                    onClick={deleteSelected}
                    className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white hover:bg-red-700"
                  >
                    Delete Selected ({selectedIds.length})
                  </button>
                </div>
              )}
            </div>
          )}

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <p className="text-sm font-medium text-slate-900">No matching items</p>
              <p className="mt-1 text-sm text-slate-500">
                Try clearing your search/closet filter or upload a new item.
              </p>
              <Link
                href="/bulk"
                className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                + Import Photos
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedCategories.map((category) => {
                const isExpanded = !!expandedCategories[category];
                const isDropTarget =
                  dragOverCategory === category &&
                  dragging?.sourceCategory !== category;

                return (
                  <section
                    key={category}
                    onDragOver={(e) => handleCategoryDragOver(e, category)}
                    onDragLeave={() => {
                      if (dragOverCategory === category) setDragOverCategory(null);
                    }}
                    onDrop={(e) => handleCategoryDrop(e, category)}
                    className={`rounded-2xl border bg-white p-3 shadow-sm transition ${
                      isDropTarget
                        ? "border-2 border-dashed border-indigo-400 bg-indigo-50/50"
                        : "border-slate-200"
                    }`}
                  >
                    <div
                      draggable
                      onDragStart={(e) => handleGroupDragStart(e, category)}
                      onDragEnd={handleDragEnd}
                      className="flex cursor-pointer items-center justify-between gap-2 px-1 py-1"
                      onClick={() => toggleCategoryExpand(category)}
                      title="Click to expand/collapse, or drag onto another group to merge"
                    >
                      <div className="flex items-center gap-2">
                        <span className="select-none text-slate-400" aria-hidden="true">
                          ⋮⋮
                        </span>
                        <h2 className="text-base font-bold text-slate-900">{category}</h2>
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {groupedByProduct[category].length}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {sectionSaved === category && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            Saved ✓
                          </span>
                        )}
                        {isExpanded && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              saveSectionChanges(category);
                            }}
                            disabled={savingSection === category}
                            className="rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                          >
                            {savingSection === category ? "Saving..." : "Save Section"}
                          </button>
                        )}
                        <span className="text-xs font-semibold text-slate-500">
                          {isExpanded ? "Collapse ▲" : "Expand ▼"}
                        </span>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 grid gap-4 border-t border-slate-100 pt-3 md:grid-cols-2">
                        {groupedByProduct[category].map((item) => {
                          const median = item.pricing?.estimated_used_median || 0;
                          const payouts = calculatePayouts(
                            median,
                            Number((median * 0.65).toFixed(2)),
                            item.attributes?.shipping_tier || "poly_mailer"
                          );
                          const best = payouts[0];
                          const displaySize = resolveDisplaySize(
                            item.attributes?.size,
                            item.attributes?.item_type,
                            sizesMap
                          );
                          const itemCloset = item.closet || "Primary Walk-In";
                          const area = getBodyAreaForItemType(item.attributes?.item_type);
                          const isBorrowed =
                            item.status === "borrowed" || itemCloset === "Borrowed";
                          const itemSites = listedSites[item.id] || [];
                          const metaParts = [
                            item.attributes?.sub_category,
                            `Size ${displaySize}`,
                            item.attributes?.color,
                            item.attributes?.material
                          ].filter(Boolean);
                          const photoCount = [
                            item.front_photo,
                            item.tag_photo,
                            item.flaw_photo,
                            item.ai_model_photo
                          ].filter(Boolean).length;

                          return (
                            <div
                              key={item.id}
                              draggable
                              onDragStart={(e) => handleItemDragStart(e, item.id, category)}
                              onDragEnd={handleDragEnd}
                              className={`flex cursor-grab flex-col justify-between gap-3 rounded-2xl border bg-slate-50/40 p-4 transition active:cursor-grabbing ${
                                selectedIds.includes(item.id)
                                  ? "border-red-300 ring-2 ring-red-100"
                                  : "border-slate-200"
                              }`}
                            >
                              <div className="flex gap-3">
                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(item.id)}
                                  onChange={() => toggleSelect(item.id)}
                                  className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300"
                                  aria-label={`Select ${item.attributes?.brand} ${item.attributes?.item_type}`}
                                />

                                <button
                                  type="button"
                                  onClick={() => openItemModal(item)}
                                  className="relative flex shrink-0 gap-1.5 rounded-xl text-left hover:ring-2 hover:ring-slate-900"
                                  title="Click to view all photos"
                                >
                                  {item.front_photo && (
                                    <img
                                      src={item.front_photo}
                                      alt={item.attributes?.item_type || "Item"}
                                      className="h-24 w-24 rounded-xl border border-slate-200 object-cover"
                                    />
                                  )}
                                  {item.ai_model_photo && (
                                    <img
                                      src={item.ai_model_photo}
                                      alt="AI Try-On Look"
                                      className="h-24 w-20 rounded-xl border border-indigo-200 object-cover"
                                      title={`Generated using ${area} Slot ${(item.try_on_ref_index || 0) + 1}`}
                                    />
                                  )}
                                  {photoCount > 1 && (
                                    <span className="absolute bottom-1 right-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                      {photoCount} photos
                                    </span>
                                  )}
                                </button>

                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openItemModal(item)}
                                      className="truncate text-left font-semibold text-slate-900 hover:underline"
                                    >
                                      {item.attributes?.brand} {item.attributes?.item_type}
                                    </button>
                                    <select
                                      value={item.status}
                                      onChange={(e) => updateStatus(item.id, e.target.value)}
                                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                                    >
                                      <option value="draft">In closet</option>
                                      <option value="listed">Listed</option>
                                      <option value="borrowed">Borrowed</option>
                                      <option value="sold">Sold</option>
                                    </select>
                                  </div>
                                  <p className="text-xs text-slate-600">{metaParts.join(" · ")}</p>
                                  <p className="text-xs text-slate-600">
                                    Retail ~${item.pricing?.retail_msrp ?? "?"} · Used Est.{" "}
                                    <span className="font-semibold text-slate-900">${median}</span>
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                      Best Net: {best?.platform.replace("_", " ")} (${best?.estimated_net_payout})
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPriceInfoItemId(
                                            priceInfoItemId === item.id ? null : item.id
                                          )
                                        }
                                        className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-200/80 text-[10px] font-bold text-emerald-900 hover:bg-emerald-300"
                                        title="View price lookup sources & platform breakdown"
                                      >
                                        i
                                      </button>
                                    </span>
                                    <select
                                      value={itemCloset}
                                      onChange={(e) => updateCloset(item.id, e.target.value)}
                                      className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
                                      title="Assign closet location"
                                    >
                                      {enabledClosetNames.map((c) => (
                                        <option key={c} value={c}>
                                          {c}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  {priceInfoItemId === item.id && renderPriceBreakdown(item)}

                                  {itemSites.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                      {itemSites.map((site) => (
                                        <span
                                          key={site}
                                          className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                                        >
                                          {site}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {isBorrowed && (
                                    <div className="pt-1">
                                      <input
                                        type="text"
                                        value={borrowedBy[item.id] || ""}
                                        onChange={(e) => updateBorrowedByLocal(item.id, e.target.value)}
                                        onBlur={() => saveBorrowedBy(item.id)}
                                        placeholder="Borrowed by (friend's name)..."
                                        className="w-full rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 placeholder:text-amber-700/70 focus:border-amber-500 focus:outline-none"
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={keywordInputs[item.id] ?? ""}
                                  onChange={(e) =>
                                    setKeywordInputs((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value
                                    }))
                                  }
                                  onBlur={() => saveKeywords(item.id)}
                                  placeholder="Keywords (e.g. wedding, golf, winter)..."
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                                />
                              </div>

                              {openSitesItemId === item.id && (
                                <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
                                  {LISTING_SITES.map((site) => {
                                    const active = itemSites.includes(site);
                                    return (
                                      <button
                                        key={site}
                                        type="button"
                                        onClick={() => toggleListingSite(item.id, site)}
                                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                          active
                                            ? "bg-slate-900 text-white"
                                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                        }`}
                                      >
                                        {active ? `✓ ${site}` : site}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {tryOnPromptOpenId === item.id && (
                                <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5">
                                  <p className="text-[11px] text-indigo-900">
                                    Clicking <strong>Cycle Next Pose</strong> rotates through your saved <strong>{area}</strong> reference photos (uses 1 credit). Don&apos;t see a pose you like? Generate a new one in{" "}
                                    <Link href="/settings" className="font-semibold underline">
                                      Settings
                                    </Link>.
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="text"
                                      value={tryOnPrompts[item.id] || ""}
                                      onChange={(e) =>
                                        setTryOnPrompts((prev) => ({
                                          ...prev,
                                          [item.id]: e.target.value
                                        }))
                                      }
                                      placeholder="Optional scene note..."
                                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                                    />
                                    <button
                                      type="button"
                                      disabled={tryOnLoadingId === item.id}
                                      onClick={() => generateLook(item, tryOnPrompts[item.id])}
                                      className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                                    >
                                      {tryOnLoadingId === item.id ? "Generating..." : "Cycle Next Pose"}
                                    </button>
                                  </div>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs font-medium">
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    onClick={() =>
                                      item.ai_model_photo
                                        ? setTryOnPromptOpenId(
                                            tryOnPromptOpenId === item.id ? null : item.id
                                          )
                                        : generateLook(item)
                                    }
                                    disabled={tryOnLoadingId === item.id}
                                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                                  >
                                    {tryOnLoadingId === item.id
                                      ? "Generating..."
                                      : item.ai_model_photo
                                      ? "Find New Look"
                                      : "Generate Look (1 cr)"}
                                  </button>
                                  <button
                                    onClick={() => refreshPrice(item)}
                                    disabled={pricingLoadingId === item.id}
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    {pricingLoadingId === item.id
                                      ? "Pricing..."
                                      : "Refresh Price (1 cr)"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOpenSitesItemId(
                                        openSitesItemId === item.id ? null : item.id
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-700 transition hover:bg-slate-50"
                                  >
                                    {itemSites.length > 0
                                      ? `Listed On (${itemSites.length})`
                                      : "Tag Listing Sites"}
                                  </button>
                                </div>

                                <button
                                  onClick={() => deleteSingle(item.id)}
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700 transition hover:bg-red-100"
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== CLOSET ZONE DRAWER / BOX ==================== */}
      {selectedZoneCategory && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/60 p-0 sm:items-center sm:p-4"
          onClick={() => setSelectedZoneCategory(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedZoneCategory}
                </h3>
                <p className="text-xs text-slate-500">
                  {zoneItems.length} item(s) in {selectedClosetView} · Tap to open photos &amp; details
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedZoneCategory(null)}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Close ✕
              </button>
            </div>

            {zoneItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Nothing in {selectedZoneCategory} yet.{" "}
                <Link href="/bulk" className="font-semibold text-slate-900 underline">
                  Import photos
                </Link>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {zoneItems.map((item) => {
                  const displaySize = resolveDisplaySize(
                    item.attributes?.size,
                    item.attributes?.item_type,
                    sizesMap
                  );
                  const median = item.pricing?.estimated_used_median || 0;
                  const borrower = borrowedBy[item.id];
                  const itemSites = listedSites[item.id] || [];
                  const kws = parseArray(item.keywords ?? item.keywords_json);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openItemModal(item)}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-slate-900 hover:bg-white active:scale-[0.99]"
                    >
                      {item.ai_model_photo || item.front_photo ? (
                        <img
                          src={item.ai_model_photo || item.front_photo}
                          alt={item.attributes?.item_type || "Item"}
                          className="h-20 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-[10px] text-slate-500">
                          No photo
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {item.attributes?.brand} {item.attributes?.item_type}
                        </p>
                        <p className="text-xs text-slate-600">
                          {item.attributes?.sub_category ? `${item.attributes.sub_category} · ` : ""}
                          Size {displaySize}
                        </p>
                        <p className="text-xs font-semibold text-emerald-700">
                          Est. ${median} · {formatStatus(item.status)}
                        </p>

                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {borrower && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              Borrowed: {borrower}
                            </span>
                          )}
                          {itemSites.map((site) => (
                            <span
                              key={site}
                              className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                            >
                              {site}
                            </span>
                          ))}
                          {kws.slice(0, 3).map((kw) => (
                            <span
                              key={kw}
                              className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700"
                            >
                              #{kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MISSING REFERENCE PHOTO MODAL ==================== */}
      {missingRefModalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setMissingRefModalItem(null)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                No Profile Photos Found
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                You don&apos;t have any reference photos saved for this body area yet. You can either add photos (your own or a stand-in mannequin/model) in{" "}
                <Link href="/settings" className="font-semibold text-indigo-600 underline">
                  Settings
                </Link>
                , or describe the look below to generate with a neutral ghost mannequin / flat-lay fallback.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">
                Describe the look you want (optional):
              </label>
              <input
                type="text"
                value={missingRefPrompt}
                onChange={(e) => setMissingRefPrompt(e.target.value)}
                placeholder="e.g. ghost mannequin studio shot, clean white background..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMissingRefModalItem(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <Link
                href="/settings"
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                Add Profile Photos
              </Link>
              <button
                type="button"
                onClick={() =>
                  generateLook(missingRefModalItem, missingRefPrompt, true)
                }
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Find Look (1 cr)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== FULL ITEM PHOTO GALLERY MODAL ==================== */}
      {modalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setModalItem(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {modalItem.attributes?.brand} {modalItem.attributes?.item_type}
                </h3>
                <p className="text-xs text-slate-500">
                  Status: {formatStatus(modalItem.status)} · Closet:{" "}
                  {modalItem.closet || "Primary Walk-In"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalItem(null)}
                className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                Close ✕
              </button>
            </div>

            {/* Pricing + Info Tooltip inside Modal */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-600">
                Retail ~${modalItem.pricing?.retail_msrp ?? "?"} · Used Est.{" "}
                <strong className="text-slate-900">
                  ${modalItem.pricing?.estimated_used_median || 0}
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  setPriceInfoItemId(
                    priceInfoItemId === modalItem.id ? null : modalItem.id
                  )
                }
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-900 hover:bg-emerald-200"
                title="View price lookup sources & platform breakdown"
              >
                i
              </button>
            </div>
            {priceInfoItemId === modalItem.id && renderPriceBreakdown(modalItem)}

            {/* Tags, Listing Sites & Borrower directly inside Modal */}
            <div className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {(listedSites[modalItem.id] || []).map((site) => (
                  <span
                    key={site}
                    className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                  >
                    Listed: {site}
                  </span>
                ))}
                {parseArray(modalItem.keywords ?? modalItem.keywords_json).map((kw) => (
                  <span
                    key={kw}
                    className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700"
                  >
                    #{kw}
                  </span>
                ))}
              </div>

              {(modalItem.status === "borrowed" ||
                modalItem.closet === "Borrowed" ||
                borrowedBy[modalItem.id]) && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                  <span className="text-xs font-semibold text-amber-900">
                    Borrowed by:
                  </span>
                  <input
                    type="text"
                    value={borrowedBy[modalItem.id] || ""}
                    onChange={(e) => updateBorrowedByLocal(modalItem.id, e.target.value)}
                    onBlur={() => saveBorrowedBy(modalItem.id)}
                    placeholder="Enter person's name..."
                    className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  />
                </div>
              )}
            </div>

            {activePhotoUrl ? (
              <div className="mt-4 flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={activePhotoUrl}
                  alt="Selected garment view"
                  className="max-h-96 object-contain"
                />
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-xs text-slate-500">
                No photos saved for this item.
              </div>
            )}

            {modalPhotos.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-3">
                {modalPhotos.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setActivePhotoUrl(p.url)}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-1 transition ${
                      activePhotoUrl === p.url
                        ? "border-slate-900 bg-slate-100"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    <img
                      src={p.url}
                      alt={p.label}
                      className="h-16 w-16 rounded-lg object-cover"
                    />
                    <span className="text-[10px] font-semibold text-slate-700">
                      {p.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading closet...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
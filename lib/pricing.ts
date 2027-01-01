export interface CompListing {
  title: string;
  price: number;
}

export function summarizeComps(comps: CompListing[]) {
  const ignoreWords = ["lot of", "bundle", "wholesale", "for parts", "damaged", "repair"];
  const prices = comps
    .filter((c) => !ignoreWords.some((w) => c.title.toLowerCase().includes(w)))
    .map((c) => c.price)
    .filter((p) => p > 0)
    .sort((a, b) => a - b);

  if (prices.length === 0) {
    return { count: 0, median: 0, p25: 0, p75: 0, localQuickSale: 0 };
  }

  const trim = prices.length >= 10 ? Math.floor(prices.length * 0.1) : 0;
  const clean = prices.slice(trim, prices.length - trim);

  const percentile = (arr: number[], p: number) => {
    const idx = (arr.length - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return Number((arr[lo] + (arr[hi] - arr[lo]) * (idx - lo)).toFixed(2));
  };

  const median = percentile(clean, 0.5);
  return {
    count: clean.length,
    median,
    p25: percentile(clean, 0.25),
    p75: percentile(clean, 0.75),
    localQuickSale: Number((median * 0.65).toFixed(2))
  };
}
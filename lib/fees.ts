export interface PlatformEstimate {
  platform: "ebay" | "poshmark" | "mercari" | "facebook_marketplace";
  suggested_list_price: number;
  estimated_fee: number;
  estimated_net_payout: number;
  reason: string;
}

export function calculatePayouts(
  usedMedian: number,
  localQuickSale: number,
  shippingTier: string
): PlatformEstimate[] {
  const ebayFee = Number((usedMedian * 0.136 + 0.4).toFixed(2));
  const poshPrice = Number((usedMedian * 1.1).toFixed(2));
  const poshFee = poshPrice < 15 ? 2.95 : Number((poshPrice * 0.2).toFixed(2));
  const mercariFee = Number((usedMedian * 0.1).toFixed(2));

  const estimates: PlatformEstimate[] = [
    {
      platform: "ebay",
      suggested_list_price: usedMedian,
      estimated_fee: ebayFee,
      estimated_net_payout: Number((usedMedian - ebayFee).toFixed(2)),
      reason: "Largest pool of buyers searching by exact brand and style code."
    },
    {
      platform: "poshmark",
      suggested_list_price: poshPrice,
      estimated_fee: poshFee,
      estimated_net_payout: Number((poshPrice - poshFee).toFixed(2)),
      reason:
        shippingTier === "heavy_box"
          ? "Flat-rate 5 lb label makes heavy items easy to ship."
          : "Good for mid-tier mall brands and bundles."
    },
    {
      platform: "mercari",
      suggested_list_price: usedMedian,
      estimated_fee: mercariFee,
      estimated_net_payout: Number((usedMedian - mercariFee).toFixed(2)),
      reason: "Simple 10% fee with no social sharing required."
    },
    {
      platform: "facebook_marketplace",
      suggested_list_price: localQuickSale,
      estimated_fee: 0,
      estimated_net_payout: localQuickSale,
      reason: "No fees or shipping box needed for local pickup."
    }
  ];

  return estimates.sort((a, b) => b.estimated_net_payout - a.estimated_net_payout);
}
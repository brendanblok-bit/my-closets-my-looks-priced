import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { query } from "@/lib/db";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const { itemId } = await req.json();
    if (!itemId) {
      return NextResponse.json({ error: "itemId is required" }, { status: 400 });
    }

    const creditRes = await query<{ credits_remaining: number }>(
      "SELECT credits_remaining FROM account_credits WHERE id = 'default'"
    );
    const creditRow = creditRes.rows[0];

    if ((creditRow?.credits_remaining ?? 0) <= 0) {
      return NextResponse.json(
        { error: "0 credits remaining. Buy a 25-credit pack ($2.99) on the Plans page." },
        { status: 402 }
      );
    }

    const itemRes = await query<{
      id: string;
      attributes_json?: string;
      pricing_json?: string;
    }>("SELECT id, attributes_json, pricing_json FROM items WHERE id = $1", [itemId]);
    const row = itemRes.rows[0];

    if (!row) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const attrs = JSON.parse(row.attributes_json || "{}");
    const existingPricing = JSON.parse(row.pricing_json || "{}");

    const prompt = `
      Estimate current secondhand resale pricing in USD for this garment:
      Brand: ${attrs.brand || "Unknown"}
      Type: ${attrs.item_type || "Garment"}
      Size: ${attrs.size || "Unknown"}
      Color: ${attrs.color || "Unknown"}
      Condition notes: ${attrs.condition_notes || "Good pre-owned"}

      Return ONLY valid JSON with no markdown fences:
      {
        "retail_msrp": number,
        "estimated_used_median": number,
        "sources_note": "short string listing typical resale benchmarks used, e.g. eBay Sold, Poshmark, Mercari comps"
      }
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [prompt]
    });

    const rawText = (response.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "");
    const parsed = JSON.parse(rawText);

    const updatedPricing = {
      ...existingPricing,
      retail_msrp: Number(parsed.retail_msrp) || existingPricing.retail_msrp || 0,
      estimated_used_median:
        Number(parsed.estimated_used_median) || existingPricing.estimated_used_median || 0
    };

    const pricedAt = new Date().toISOString();
    const sourcesNote =
      parsed.sources_note || "AI resale estimate (eBay Sold, Poshmark, Mercari benchmarks)";

    await query(
      `UPDATE items
       SET pricing_json = $1,
           priced_at = $2,
           pricing_sources = $3
       WHERE id = $4`,
      [JSON.stringify(updatedPricing), pricedAt, sourcesNote, itemId]
    );

    const updatedCreditsRes = await query<{ credits_remaining: number }>(
      `UPDATE account_credits
       SET credits_remaining = credits_remaining - 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 'default'
       RETURNING credits_remaining`
    );

    return NextResponse.json({
      ok: true,
      pricing: updatedPricing,
      priced_at: pricedAt,
      pricing_sources: sourcesNote,
      credits_remaining: updatedCreditsRes.rows[0]?.credits_remaining ?? 0
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
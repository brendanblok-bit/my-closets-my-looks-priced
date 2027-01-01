import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import crypto from "crypto";
import { query } from "@/lib/db";
import { uploadBufferToR2 } from "@/lib/r2";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const front = formData.get("front") as File | null;
    const tag = formData.get("tag") as File | null;
    const flaw = formData.get("flaw") as File | null;
    const userNotes = (formData.get("notes") as string) || "";

    if (!front) {
      return NextResponse.json({ error: "Front photo is required" }, { status: 400 });
    }

    const itemId = `item_${crypto.randomBytes(4).toString("hex")}`;
    const imageParts: any[] = [];
    const savedPaths: Record<string, string | null> = { front: null, tag: null, flaw: null };

    for (const [label, file] of Object.entries({ front, tag, flaw })) {
      if (!file) continue;
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const contentType = file.type || "image/jpeg";
      const key = `items/${itemId}/${itemId}_${label}.${ext}`;

      const publicUrl = await uploadBufferToR2(buffer, key, contentType);
      savedPaths[label] = publicUrl;

      imageParts.push({
        inlineData: { data: buffer.toString("base64"), mimeType: contentType }
      });
    }

    const prompt = `
      Analyze these clothing photos (front, care/neck tag, and optional flaw) for resale.
      Additional seller notes: "${userNotes}".
      Read the tag carefully for brand, RN number, style code, size, and fabric composition.
      Generate an exact search query and a broader comparable fallback query.
      Estimate retail MSRP (USD) and typical used sold median (USD) as an initial baseline.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [prompt, ...imageParts],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            attributes: {
              type: Type.OBJECT,
              properties: {
                brand: { type: Type.STRING },
                item_type: { type: Type.STRING },
                style_name: { type: Type.STRING },
                style_code_or_rn: { type: Type.STRING },
                size: { type: Type.STRING },
                color: { type: Type.STRING },
                material: { type: Type.STRING },
                condition: { type: Type.STRING },
                condition_notes: { type: Type.STRING },
                shipping_tier: { type: Type.STRING }
              }
            },
            search_queries: {
              type: Type.OBJECT,
              properties: {
                exact: { type: Type.STRING },
                comparable: { type: Type.STRING }
              }
            },
            initial_pricing: {
              type: Type.OBJECT,
              properties: {
                retail_msrp: { type: Type.NUMBER },
                estimated_used_median: { type: Type.NUMBER }
              }
            },
            listing_copy: {
              type: Type.OBJECT,
              properties: {
                ebay_title_80: { type: Type.STRING },
                poshmark_title: { type: Type.STRING },
                description: { type: Type.STRING }
              }
            }
          }
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");

    await query(
      `INSERT INTO items (id, front_photo, tag_photo, flaw_photo, attributes_json, search_queries_json, pricing_json, listing_copy_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        itemId,
        savedPaths.front,
        savedPaths.tag,
        savedPaths.flaw,
        JSON.stringify(parsed.attributes || {}),
        JSON.stringify(parsed.search_queries || {}),
        JSON.stringify(parsed.initial_pricing || {}),
        JSON.stringify(parsed.listing_copy || {})
      ]
    );

    return NextResponse.json({ id: itemId, ...parsed, photos: savedPaths });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
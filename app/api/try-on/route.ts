import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { readFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { query } from "@/lib/db";
import { uploadBufferToR2 } from "@/lib/r2";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { itemId, referencePhotoDataUrl, refIndex, area, customPrompt } = body;

    if (!itemId) {
      return NextResponse.json({ error: "itemId is required" }, { status: 400 });
    }
    if (!referencePhotoDataUrl || !referencePhotoDataUrl.startsWith("data:image/")) {
      return NextResponse.json(
        { error: `No reference photo saved for the "${area || "upper"}" area. Add one in Settings first.` },
        { status: 400 }
      );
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

    const itemRes = await query<{ id: string; front_photo?: string; attributes_json?: string }>(
      "SELECT id, front_photo, attributes_json FROM items WHERE id = $1",
      [itemId]
    );
    const row = itemRes.rows[0];

    if (!row || !row.front_photo) {
      return NextResponse.json(
        { error: "Item or front photo not found." },
        { status: 404 }
      );
    }

    let garmentBuffer: Buffer;
    let garmentMime: string;

    if (row.front_photo.startsWith("http://") || row.front_photo.startsWith("https://")) {
      const imgRes = await fetch(row.front_photo);
      if (!imgRes.ok) {
        return NextResponse.json(
          { error: "Failed to fetch garment front photo from storage." },
          { status: 502 }
        );
      }
      const arrayBuf = await imgRes.arrayBuffer();
      garmentBuffer = Buffer.from(arrayBuf);
      garmentMime =
        imgRes.headers.get("content-type") ||
        (row.front_photo.endsWith(".webp")
          ? "image/webp"
          : row.front_photo.endsWith(".png")
          ? "image/png"
          : "image/jpeg");
    } else {
      const relativeGarmentPath = row.front_photo.replace(/^\/+/, "");
      const garmentDiskPath = path.join(process.cwd(), "public", relativeGarmentPath);
      garmentBuffer = await readFile(garmentDiskPath);
      garmentMime = row.front_photo.endsWith(".webp")
        ? "image/webp"
        : row.front_photo.endsWith(".png")
        ? "image/png"
        : "image/jpeg";
    }

    const match = referencePhotoDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      return NextResponse.json(
        { error: "Invalid reference photo format." },
        { status: 400 }
      );
    }

    const attrs = JSON.parse(row.attributes_json || "{}");
    const itemDesc = `${attrs.brand || ""} ${attrs.color || ""} ${attrs.item_type || "garment"}`.trim();
    const scenePrompt = (customPrompt || "").trim()
      ? `Style and scene direction: ${customPrompt.trim()}.`
      : "Natural casual standing pose in soft daylight matching the reference pose.";

    const prompt = `
      Create a realistic photo of the exact person from the second image (reference photo for ${area || "upper"} body) wearing the exact garment shown in the first image (${itemDesc}).
      Keep the person's face, hair, skin tone, and body build consistent with the reference photo.
      Keep the garment's color, pattern, texture, logos, and cut faithful to the first photo.
      ${scenePrompt}
      Output a single clean photograph with no text or watermarks.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-nano-banana-2.1",
      contents: [
        prompt,
        {
          inlineData: {
            data: garmentBuffer.toString("base64"),
            mimeType: garmentMime
          }
        },
        {
          inlineData: {
            data: match[2],
            mimeType: match[1]
          }
        }
      ],
      config: {
        responseModalities: ["IMAGE", "TEXT"]
      }
    });

    const parts = response.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((p: any) => p.inlineData?.data);

    if (!imagePart?.inlineData?.data) {
      return NextResponse.json(
        { error: "No image was returned by the model. Check your GEMINI_API_KEY image model access." },
        { status: 502 }
      );
    }

    const outMime = imagePart.inlineData.mimeType || "image/png";
    const ext = outMime.includes("webp")
      ? "webp"
      : outMime.includes("jpeg") || outMime.includes("jpg")
      ? "jpg"
      : "png";
    const fileName = `tryon_${itemId}_${crypto.randomBytes(3).toString("hex")}.${ext}`;
    const key = `items/${itemId}/${fileName}`;
    const outBuffer = Buffer.from(imagePart.inlineData.data, "base64");

    const publicUrl = await uploadBufferToR2(outBuffer, key, outMime);
    const nextRefIndex = typeof refIndex === "number" ? refIndex : 0;

    await query(
      `UPDATE items
       SET ai_model_photo = $1,
           try_on_count = COALESCE(try_on_count, 0) + 1,
           try_on_ref_index = $2
       WHERE id = $3`,
      [publicUrl, nextRefIndex, itemId]
    );

    const updatedRes = await query<{ credits_remaining: number }>(
      `UPDATE account_credits
       SET credits_remaining = credits_remaining - 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 'default'
       RETURNING credits_remaining`
    );

    return NextResponse.json({
      ok: true,
      ai_model_photo: publicUrl,
      try_on_ref_index: nextRefIndex,
      credits_remaining: updatedRes.rows[0]?.credits_remaining ?? 0
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
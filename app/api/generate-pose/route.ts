import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import { query } from "@/lib/db";
import { uploadBufferToR2 } from "@/lib/r2";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const { area, basePhotoDataUrl, posePrompt } = await req.json();

    if (!posePrompt || !posePrompt.trim()) {
      return NextResponse.json(
        { error: "Please enter a pose or look description." },
        { status: 400 }
      );
    }

    const creditRes = await query<{ credits_remaining: number }>(
      "SELECT credits_remaining FROM account_credits WHERE id = 'default'"
    );
    const remaining = creditRes.rows[0]?.credits_remaining ?? 0;
    if (remaining <= 0) {
      return NextResponse.json(
        { error: "You have 0 try-on credits remaining. Grab a credit pack on the Plans page." },
        { status: 402 }
      );
    }

    const contents: any[] = [];
    if (basePhotoDataUrl && basePhotoDataUrl.startsWith("data:image/")) {
      const match = basePhotoDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        contents.push(`
          Create a clean, realistic reference photo of this exact same person for a virtual closet try-on system.
          Focus area: ${area || "upper"} body.
          Requested pose/look: ${posePrompt.trim()}.
          Keep their face, hair, skin tone, and body build consistent with the provided photo.
          Neutral lighting, clean background, no text or watermarks.
        `);
        contents.push({
          inlineData: { data: match[2], mimeType: match[1] }
        });
      }
    } else if (
      basePhotoDataUrl &&
      (basePhotoDataUrl.startsWith("http://") || basePhotoDataUrl.startsWith("https://"))
    ) {
      const imgRes = await fetch(basePhotoDataUrl);
      if (imgRes.ok) {
        const buffer = Buffer.from(await imgRes.arrayBuffer());
        const mimeType = imgRes.headers.get("content-type") || "image/jpeg";
        contents.push(`
          Create a clean, realistic reference photo of this exact same person for a virtual closet try-on system.
          Focus area: ${area || "upper"} body.
          Requested pose/look: ${posePrompt.trim()}.
          Keep their face, hair, skin tone, and body build consistent with the provided photo.
          Neutral lighting, clean background, no text or watermarks.
        `);
        contents.push({
          inlineData: { data: buffer.toString("base64"), mimeType }
        });
      }
    }

    if (contents.length === 0) {
      contents.push(`
        Create a clean, realistic studio reference photo for a virtual closet try-on system.
        Focus area: ${area || "upper"} body.
        Requested pose/look: ${posePrompt.trim()}.
        Neutral lighting, clean background, no text or watermarks.
      `);
    }

    const response = await ai.models.generateContent({
      model: "gemini-nano-banana-2.1",
      contents,
      config: { responseModalities: ["IMAGE", "TEXT"] }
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
    const fileName = `pose_${crypto.randomBytes(4).toString("hex")}.${ext}`;
    const key = `profiles/${area || "upper"}/${fileName}`;
    const outBuffer = Buffer.from(imagePart.inlineData.data, "base64");

    const publicUrl = await uploadBufferToR2(outBuffer, key, outMime);

    const updatedRes = await query<{ credits_remaining: number }>(
      `UPDATE account_credits
       SET credits_remaining = credits_remaining - 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 'default'
       RETURNING credits_remaining`
    );

    return NextResponse.json({
      ok: true,
      url: publicUrl,
      dataUrl: publicUrl,
      credits_remaining: updatedRes.rows[0]?.credits_remaining ?? 0
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
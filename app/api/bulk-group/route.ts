import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import crypto from "crypto";
import { uploadBufferToR2 } from "@/lib/r2";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const files = formData.getAll("photos") as File[];

    if (!files.length) {
      return NextResponse.json({ error: "No photos uploaded" }, { status: 400 });
    }

    const batchId = `batch_${crypto.randomBytes(3).toString("hex")}`;
    const savedFiles: { index: number; url: string; filename: string }[] = [];
    const imageParts: any[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const fileName = `${batchId}_${i}.${ext}`;
      const contentType = file.type || "image/jpeg";
      const key = `batches/${batchId}/${fileName}`;

      const publicUrl = await uploadBufferToR2(buffer, key, contentType);

      savedFiles.push({ index: i, url: publicUrl, filename: fileName });
      imageParts.push({ text: `Photo index ${i}:` });
      imageParts.push({
        inlineData: { data: buffer.toString("base64"), mimeType: contentType }
      });
    }

    const prompt = `
      You are looking at ${files.length} uploaded clothing photos (indexed 0 to ${files.length - 1}).
      Group the photos that belong to the exact same physical garment into ONE object inside "groups".
      RULES:
- Every object in "groups" MUST contain ALL required fields (group_label, confidence, needs_clarification, clarification_question, photos, attributes, estimated_used_median, retail_msrp, draft_description).
- Do NOT create separate objects for photos vs. labels vs. attributes—keep them together in the same garment object.
- Every photo index from 0 to ${files.length - 1} must appear in exactly one group.
- For each photo, set "role" ("front", "tag", "flaw", or "other") and "rotation" (0, 90, 180, or 270) to make it right-side up.
- If you are unsure whether photos belong together or can't read a tag/size, set needs_clarification to true and write a concise clarification_question.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: [prompt, ...imageParts],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["groups"],
          properties: {
            groups: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: [
                  "group_label",
                  "confidence",
                  "needs_clarification",
                  "clarification_question",
                  "photos",
                  "attributes",
                  "estimated_used_median",
                  "retail_msrp",
                  "draft_description"
                ],
                properties: {
                  group_label: { type: Type.STRING },
                  confidence: { type: Type.STRING },
                  needs_clarification: { type: Type.BOOLEAN },
                  clarification_question: { type: Type.STRING },
                  photos: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ["index", "role", "rotation"],
                      properties: {
                        index: { type: Type.NUMBER },
                        role: { type: Type.STRING },
                        rotation: { type: Type.NUMBER }
                      }
                    }
                  },
                  attributes: {
                    type: Type.OBJECT,
                    required: ["brand", "item_type", "size", "color", "condition_notes"],
                    properties: {
                      brand: { type: Type.STRING },
                      item_type: { type: Type.STRING },
                      size: { type: Type.STRING },
                      color: { type: Type.STRING },
                      condition_notes: { type: Type.STRING }
                    }
                  },
                  estimated_used_median: { type: Type.NUMBER },
                  retail_msrp: { type: Type.NUMBER },
                  draft_description: { type: Type.STRING }
                }
              }
            }
          }
        }
      }
    });

    const parsed = JSON.parse(response.text || '{"groups":[]}');
    return NextResponse.json({ batchId, files: savedFiles, groups: parsed.groups || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
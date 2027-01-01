import { NextRequest, NextResponse } from "next/server";
import convert from "heic-convert";
import { getBufferFromR2, deleteFromR2ByKey } from "@/lib/r2";

export async function POST(req: NextRequest) {
  let r2KeyToCleanup: string | null = null;

  try {
    let inputBuffer: Buffer;
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      const body = await req.json();
      if (!body.r2Key || typeof body.r2Key !== "string") {
        return NextResponse.json({ error: "No r2Key provided." }, { status: 400 });
      }
      r2KeyToCleanup = body.r2Key;
      inputBuffer = await getBufferFromR2(body.r2Key);
    } else {
      const formData = await req.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "No file provided." }, { status: 400 });
      }
      inputBuffer = Buffer.from(await file.arrayBuffer());
    }

    const outputBuffer = await convert({
      buffer: inputBuffer,
      format: "JPEG",
      quality: 0.9
    });

    return new NextResponse(Buffer.from(outputBuffer), {
      status: 200,
      headers: { "Content-Type": "image/jpeg" }
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Could not convert HEIC file on server." },
      { status: 422 }
    );
  } finally {
    if (r2KeyToCleanup) {
      deleteFromR2ByKey(r2KeyToCleanup).catch(() => {});
    }
  }
}
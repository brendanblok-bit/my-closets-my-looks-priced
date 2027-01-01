import { NextRequest, NextResponse } from "next/server";
import convert from "heic-convert";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());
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
  }
}
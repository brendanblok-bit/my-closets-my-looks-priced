import { NextRequest, NextResponse } from "next/server";
import { createPresignedUploadUrl } from "@/lib/r2";

export async function POST(req: NextRequest) {
  try {
    const { filename, contentType } = await req.json();
    const safeName = (filename || "upload.heic").replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `tmp-heic/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
    const uploadUrl = await createPresignedUploadUrl(
      key,
      contentType || "application/octet-stream"
    );

    return NextResponse.json({ uploadUrl, key });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Could not generate presigned upload URL." },
      { status: 500 }
    );
  }
}
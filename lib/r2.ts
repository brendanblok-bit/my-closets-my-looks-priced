import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID!;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID!;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY!;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || "my-closets-my-looks-priced";
const R2_PUBLIC_URL = (
  process.env.R2_PUBLIC_URL || "https://pub-ae65adc8235b4b6b84e747ac657d034c.r2.dev"
).replace(/\/$/, "");

export const r2Client = new S3Client({
  region: "auto",
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY
  }
});

/**
 * Uploads a raw Buffer to Cloudflare R2 and returns the public URL.
 */
export async function uploadBufferToR2(
  buffer: Buffer,
  key: string,
  contentType = "image/webp"
): Promise<string> {
  await r2Client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: contentType
    })
  );
  return `${R2_PUBLIC_URL}/${key}`;
}

/**
 * Parses a base64 data URL (e.g. "data:image/webp;base64,...") and uploads it to R2.
 * Returns the public R2 URL, or the original string if it's already an http(s) URL.
 */
export async function uploadDataUrlToR2(
  dataUrl: string,
  keyPrefix = "items"
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith("data:")) {
    return dataUrl;
  }

  const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) {
    throw new Error("Invalid data URL format");
  }

  const contentType = matches[1];
  const base64Data = matches[2];
  const buffer = Buffer.from(base64Data, "base64");
  const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") || "webp";
  const key = `${keyPrefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  return uploadBufferToR2(buffer, key, contentType);
}

/**
 * Deletes an object from R2 given its full public URL.
 */
export async function deleteFromR2ByUrl(publicUrl: string | null | undefined) {
  if (!publicUrl || !publicUrl.startsWith(R2_PUBLIC_URL)) return;
  const key = publicUrl.replace(`${R2_PUBLIC_URL}/`, "");
  await r2Client.send(
    new DeleteObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key
    })
  );
}
import {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand
  } from "@aws-sdk/client-s3";
  import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
  
  const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID!;
  const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID!;
  const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY!;
  const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || "my-closets-my-looks-priced";
  const R2_PUBLIC_URL = (
    process.env.R2_PUBLIC_URL || "https://pub-ae65adc8235b4b6b84e747ac657d034c.r2.dev"
  ).replace(/\/$/, "");
  
  export const r2Client = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY
    }
  });
  
  /**
   * Uploads a raw Buffer to Cloudflare R2 and returns the public URL.
   */
  export async function uploadBufferToR2(
    buffer: Buffer,
    key: string,
    contentType = "image/webp"
  ): Promise<string> {
    await r2Client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType
      })
    );
    return `${R2_PUBLIC_URL}/${key}`;
  }
  
  /**
   * Parses a base64 data URL (e.g. "data:image/webp;base64,...") and uploads it to R2.
   * Returns the public R2 URL, or the original string if it's already an http(s) URL.
   */
  export async function uploadDataUrlToR2(
    dataUrl: string,
    keyPrefix = "items"
  ): Promise<string> {
    if (!dataUrl || !dataUrl.startsWith("data:")) {
      return dataUrl;
    }
  
    const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!matches) {
      throw new Error("Invalid data URL format");
    }
  
    const contentType = matches[1];
    const base64Data = matches[2];
    const buffer = Buffer.from(base64Data, "base64");
    const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") || "webp";
    const key = `${keyPrefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  
    return uploadBufferToR2(buffer, key, contentType);
  }
  
  /**
   * Deletes an object from R2 given its full public URL.
   */
  export async function deleteFromR2ByUrl(publicUrl: string | null | undefined) {
    if (!publicUrl || !publicUrl.startsWith(R2_PUBLIC_URL)) return;
    const key = publicUrl.replace(`${R2_PUBLIC_URL}/`, "");
    await r2Client.send(
      new DeleteObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key
      })
    );
  }
  
  /**
   * Generates a short-lived presigned PUT URL so the browser can upload large files directly to R2.
   */
  export async function createPresignedUploadUrl(
    key: string,
    contentType = "application/octet-stream",
    expiresInSeconds = 300
  ): Promise<string> {
    return getSignedUrl(
      r2Client,
      new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        ContentType: contentType
      }),
      { expiresIn: expiresInSeconds }
    );
  }
  
  /**
   * Downloads an object from R2 as a Buffer.
   */
  export async function getBufferFromR2(key: string): Promise<Buffer> {
    const res = await r2Client.send(
      new GetObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key
      })
    );
    if (!res.Body) {
      throw new Error(`Empty body for R2 key: ${key}`);
    }
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }
  
  /**
   * Deletes an object from R2 by key.
   */
  export async function deleteFromR2ByKey(key: string) {
    await r2Client.send(
      new DeleteObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key
      })
    );
  }
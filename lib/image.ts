const MAX_DIMENSION = 1200;
const WEBP_QUALITY = 0.8;
const MAX_RAW_BYTES = 15 * 1024 * 1024; // 15 MB raw ceiling
const MAX_SERVER_CONVERT_BYTES = 4 * 1024 * 1024; // Stay under Vercel's 4.5 MB payload limit

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  return (
    name.endsWith(".heic") ||
    name.endsWith(".heif") ||
    type === "image/heic" ||
    type === "image/heif"
  );
}

async function canBrowserDecode(file: File): Promise<boolean> {
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
    return true;
  } catch {
    return false;
  }
}

async function convertHeicIfNeeded(file: File): Promise<File> {
  if (!isHeicFile(file)) return file;

  // 1) If the browser can decode HEIC/HEIF natively, skip conversion completely
  if (await canBrowserDecode(file)) {
    return file;
  }

  // 2) Try browser conversion via heic2any
  try {
    const heic2any = (await import("heic2any")).default;
    const converted = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.9
    });
    const blob = Array.isArray(converted) ? converted[0] : converted;
    const newName = file.name.replace(/\.(heic|heif)$/i, ".jpg");
    return new File([blob], newName, { type: "image/jpeg" });
  } catch {
    // 3) Fallback to server conversion (via R2 presigned URL if over 4 MB)
    let res: Response;

    if (file.size > MAX_SERVER_CONVERT_BYTES) {
      const presignRes = await fetch("/api/r2-presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || "image/heif"
        })
      });

      if (!presignRes.ok) {
        throw new Error(`Could not prepare upload for "${file.name}".`);
      }

      const { uploadUrl, key } = await presignRes.json();

      const putRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "image/heif" },
        body: file
      });

      if (!putRes.ok) {
        throw new Error(`Failed to upload "${file.name}" for conversion.`);
      }

      res = await fetch("/api/convert-heic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ r2Key: key })
      });
    } else {
      const formData = new FormData();
      formData.append("file", file);
      res = await fetch("/api/convert-heic", {
        method: "POST",
        body: formData
      });
    }

    if (!res.ok) {
      throw new Error(
        `This photo ("${file.name}") uses a HEIC/HEIF format that couldn't be converted. Export it as JPG/PNG or switch Camera → Formats → Most Compatible.`
      );
    }

    const blob = await res.blob();
    const newName = file.name.replace(/\.(heic|heif)$/i, ".jpg");
    return new File([blob], newName, { type: "image/jpeg" });
  }
}

export async function compressImageToWebP(file: File): Promise<File> {
  if (file.size > MAX_RAW_BYTES) {
    throw new Error(
      `File "${file.name}" is too large (${formatBytes(file.size)}). Max is 15 MB.`
    );
  }

  const usableFile = await convertHeicIfNeeded(file);

  if (!usableFile.type.startsWith("image/") && !isHeicFile(usableFile)) {
    throw new Error(`"${file.name}" is not a supported image file.`);
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(usableFile);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        if (width >= height) {
          height = Math.round((height * MAX_DIMENSION) / width);
          width = MAX_DIMENSION;
        } else {
          width = Math.round((width * MAX_DIMENSION) / height);
          height = MAX_DIMENSION;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        reject(new Error("Could not initialize canvas for image compression."));
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error(`Failed to compress "${file.name}" to WebP.`));
            return;
          }
          const webpName = usableFile.name.replace(/\.[^.]+$/, "") + ".webp";
          resolve(new File([blob], webpName, { type: "image/webp" }));
        },
        "image/webp",
        WEBP_QUALITY
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not decode "${file.name}".`));
    };

    img.src = objectUrl;
  });
}
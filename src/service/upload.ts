import { throwIfNotOk } from "../lib/apiError";

export type UploadPurpose = "form_image" | "board_avatar";

export type UploadProgress = {
  loaded: number;
  total: number;
  percent: number;
};

export type UploadSignatureRequest = {
  purpose: UploadPurpose;
  formSlug?: string;
  fieldKey?: string;
};

export type UploadSignature = {
  provider: string;
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  folder: string;
  tags: string;
  overwrite: "false";
  resourceType: "image";
  uploadId: string;
  maxBytes: number;
  allowedFormats: string[];
  expiresAt: string;
};

export type ConfirmedUpload = {
  uploadId: string;
  publicId: string;
  secureUrl: string;
  assetId: string;
  bytes: number;
  format: string;
  width?: number;
  height?: number;
  uploadedAt: string;
};

export type UploadImageSignedInput = {
  file: File;
  purpose: UploadPurpose;
  formSlug?: string;
  fieldKey?: string;
  onProgress?: (progress: UploadProgress) => void;
};

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const DEFAULT_MAX_BYTES: Record<UploadPurpose, number> = {
  form_image: 5 * 1024 * 1024,
  board_avatar: 10 * 1024 * 1024,
};

function getDefaultMaxBytes(purpose: UploadPurpose): number {
  return DEFAULT_MAX_BYTES[purpose];
}

function assertValidFile(file: File, purpose: UploadPurpose): void {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error("Only JPG, PNG, and WebP images are allowed.");
  }

  const maxBytes = getDefaultMaxBytes(purpose);
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`Image is too large. Maximum size is ${maxMb}MB.`);
  }
}

async function requestSignature(
  input: UploadSignatureRequest,
): Promise<UploadSignature> {
  const body: UploadSignatureRequest = { purpose: input.purpose };
  if (input.purpose === "form_image") {
    if (!input.formSlug || !input.fieldKey) {
      throw new Error("formSlug and fieldKey are required for form image uploads.");
    }
    body.formSlug = input.formSlug;
    body.fieldKey = input.fieldKey;
  }

  const res = await fetch("/api/v1/uploads/signature", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await throwIfNotOk(res);
  const json = await res.json();
  return (json.data ?? json) as UploadSignature;
}

function uploadToCloudinary(
  file: File,
  signature: UploadSignature,
  onProgress?: (progress: UploadProgress) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", signature.apiKey);
    formData.append("timestamp", String(signature.timestamp));
    formData.append("signature", signature.signature);
    formData.append("public_id", signature.publicId);
    formData.append("folder", signature.folder);
    formData.append("tags", signature.tags);
    formData.append("overwrite", signature.overwrite);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", signature.uploadUrl);

    xhr.upload.onprogress = (event) => {
      if (!onProgress) return;
      const total = event.lengthComputable ? event.total : file.size;
      const loaded = event.loaded;
      const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      onProgress({ loaded, total, percent });
    };

    xhr.onerror = () => {
      reject(new Error("Image upload failed. Please check your connection and try again."));
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }

      let message = `Image upload failed (${xhr.status}).`;
      try {
        const body = JSON.parse(xhr.responseText) as {
          error?: { message?: string };
        };
        const cloudinaryMessage = body?.error?.message;
        if (typeof cloudinaryMessage === "string" && cloudinaryMessage.length > 0) {
          message = `Image upload failed: ${cloudinaryMessage.slice(0, 300)}`;
        }
      } catch {
        // ignore parse errors and use the generic message
      }
      reject(new Error(message));
    };

    xhr.send(formData);
  });
}

async function confirmUpload(
  uploadId: string,
  publicId: string,
): Promise<ConfirmedUpload> {
  const res = await fetch("/api/v1/uploads/confirm", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploadId, publicId }),
  });
  await throwIfNotOk(res);
  const json = await res.json();
  return (json.data ?? json) as ConfirmedUpload;
}

export async function uploadImageSigned({
  file,
  purpose,
  formSlug,
  fieldKey,
  onProgress,
}: UploadImageSignedInput): Promise<ConfirmedUpload> {
  assertValidFile(file, purpose);

  const signature = await requestSignature({ purpose, formSlug, fieldKey });

  if (file.size > signature.maxBytes) {
    const maxMb = Math.round(signature.maxBytes / (1024 * 1024));
    throw new Error(`Image is too large. Maximum size is ${maxMb}MB.`);
  }

  await uploadToCloudinary(file, signature, onProgress);

  return confirmUpload(signature.uploadId, signature.publicId);
}

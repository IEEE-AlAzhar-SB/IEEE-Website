import type { CommitteeRegistration, FormField, ImageAnswer } from "../features/forms/types";

export const DRAFT_KEY_PREFIX = "ieee:form-draft:";
export const DRAFT_VERSION = 1;
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface StoredFormDraft<T> {
  version: number;
  savedAt: number;
  values: T;
}

function getStorageKey(draftKey: string): string {
  return `${DRAFT_KEY_PREFIX}${draftKey}`;
}

/**
 * Read a persisted form draft from localStorage, returning null if missing,
 * malformed, version-mismatched, or expired past DRAFT_TTL_MS.
 */
export function readFormDraft<T>(draftKey: string): StoredFormDraft<T> | null {
  try {
    const raw = window.localStorage.getItem(getStorageKey(draftKey));
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return null;
    }

    const candidate = parsed as Partial<StoredFormDraft<T>>;
    if (
      candidate.version !== DRAFT_VERSION ||
      typeof candidate.savedAt !== "number" ||
      !Number.isFinite(candidate.savedAt) ||
      typeof candidate.values !== "object" ||
      candidate.values === null ||
      Array.isArray(candidate.values)
    ) {
      return null;
    }

    if (Date.now() - candidate.savedAt > DRAFT_TTL_MS) {
      clearFormDraft(draftKey);
      return null;
    }

    return {
      version: candidate.version,
      savedAt: candidate.savedAt,
      values: candidate.values as T,
    };
  } catch {
    return null;
  }
}

/**
 * Write form values to localStorage with version and timestamp metadata.
 * Fails safely when storage is unavailable or quota is exceeded.
 */
export function writeFormDraft<T>(draftKey: string, values: T): boolean {
  try {
    const payload: StoredFormDraft<T> = {
      version: DRAFT_VERSION,
      savedAt: Date.now(),
      values,
    };
    window.localStorage.setItem(getStorageKey(draftKey), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/** Remove a saved form draft from localStorage if present. */
export function clearFormDraft(draftKey: string): void {
  try {
    window.localStorage.removeItem(getStorageKey(draftKey));
  } catch {
    // Ignore storage errors (private browsing / disabled storage).
  }
}

/** Format a savedAt epoch timestamp as a human-readable relative age. */
export function formatDraftRelativeTime(savedAt: number): string {
  const diffMs = Math.max(0, Date.now() - savedAt);
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes === 1) return "1 minute ago";
  if (minutes < 60) return `${minutes} minutes ago`;

  const hours = Math.floor(minutes / 60);
  if (hours === 1) return "1 hour ago";
  if (hours < 24) return `${hours} hours ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function isImageAnswer(value: unknown): value is ImageAnswer {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.publicId === "string" &&
    obj.publicId.length > 0 &&
    typeof obj.secureUrl === "string" &&
    obj.secureUrl.length > 0 &&
    typeof obj.uploadedAt === "string" &&
    obj.uploadedAt.length > 0
  );
}

/** Return true if any form field holds a non-empty string, finite number, non-empty array, or confirmed image answer. */
export function hasNonEmptyValues(values: Record<string, unknown>): boolean {
  for (const value of Object.values(values)) {
    if (typeof value === "string" && value.trim() !== "") return true;
    if (typeof value === "number" && Number.isFinite(value)) return true;
    if (Array.isArray(value) && value.length > 0) return true;
    if (isImageAnswer(value)) return true;
  }
  return false;
}

function isCommitteeEntry(entry: unknown): entry is CommitteeRegistration {
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    return false;
  }
  const obj = entry as Record<string, unknown>;
  return (
    typeof obj.section === "string" &&
    typeof obj.committee === "string" &&
    typeof obj.role === "string"
  );
}

/**
 * Reconcile raw draft values against the current DynamicForm field schema,
 * dropping stale/unknown keys, invalid option shapes, and password fields.
 */
export function sanitizeDynamicFormDraft(
  fields: FormField[],
  rawValues: Record<string, unknown>,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};

  for (const field of fields) {
    const isArrayField =
      field.type === "checkbox" || field.type === "committeeSelector";
    const defaultValue = isArrayField ? [] : field.type === "image" ? null : "";

    if ((field.type as string) === "password") {
      sanitized[field.key] = "";
      continue;
    }

    const raw = rawValues[field.key];
    if (raw === undefined || raw === null) {
      sanitized[field.key] = defaultValue;
      continue;
    }

    if (field.type === "checkbox") {
      if (Array.isArray(raw)) {
        const allowed = new Set(field.options);
        sanitized[field.key] = raw.filter(
          (item): item is string => typeof item === "string" && allowed.has(item),
        );
      } else {
        sanitized[field.key] = [];
      }
    } else if (field.type === "committeeSelector") {
      if (Array.isArray(raw)) {
        sanitized[field.key] = raw
          .filter(isCommitteeEntry)
          .map((entry) => ({
            section: entry.section,
            committee: entry.committee,
            role: entry.role,
          }));
      } else {
        sanitized[field.key] = [];
      }
    } else if (field.type === "select" || field.type === "radio") {
      if (
        typeof raw === "string" &&
        (raw === "" || field.options.includes(raw))
      ) {
        sanitized[field.key] = raw;
      } else {
        sanitized[field.key] = "";
      }
    } else if (field.type === "number") {
      if (raw === "" || (typeof raw === "number" && Number.isFinite(raw))) {
        sanitized[field.key] = raw;
      } else {
        sanitized[field.key] = "";
      }
    } else if (field.type === "image") {
      if (isImageAnswer(raw)) {
        const obj = raw as unknown as Record<string, unknown>;
        const cleaned: ImageAnswer = {
          publicId: raw.publicId,
          secureUrl: raw.secureUrl,
          uploadedAt: raw.uploadedAt,
        };
        if (typeof obj.assetId === "string" && obj.assetId) {
          cleaned.assetId = obj.assetId;
        }
        if (
          obj.format === "jpg" ||
          obj.format === "jpeg" ||
          obj.format === "png" ||
          obj.format === "webp"
        ) {
          cleaned.format = obj.format;
        }
        if (typeof obj.bytes === "number" && Number.isFinite(obj.bytes)) {
          cleaned.bytes = obj.bytes;
        }
        if (typeof obj.width === "number" && Number.isFinite(obj.width)) {
          cleaned.width = obj.width;
        }
        if (typeof obj.height === "number" && Number.isFinite(obj.height)) {
          cleaned.height = obj.height;
        }
        sanitized[field.key] = cleaned;
      } else {
        sanitized[field.key] = null;
      }
    } else {
      sanitized[field.key] = typeof raw === "string" ? raw : "";
    }
  }

  return sanitized;
}

/** Return a shallow copy of DynamicForm values omitting any password fields before storage. */
export function stripSensitiveDynamicFormValues(
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  const passwordKeys = new Set(
    fields
      .filter((field) => (field.type as string) === "password")
      .map((field) => field.key),
  );

  if (passwordKeys.size === 0) return { ...values };

  const copy: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(values)) {
    if (!passwordKeys.has(key)) {
      copy[key] = val;
    }
  }
  return copy;
}

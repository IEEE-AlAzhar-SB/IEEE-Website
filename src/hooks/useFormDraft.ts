import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearFormDraft,
  hasNonEmptyValues,
  readFormDraft,
  writeFormDraft,
} from "../lib/formDraftStorage";

export interface UseFormDraftOptions<T extends Record<string, unknown>> {
  draftKey: string;
  enabled: boolean;
  values: T;
  isDirty: boolean;
  isSubmitted: boolean;
  sanitize?: (raw: Record<string, unknown>) => T;
  prepareForSave?: (values: T) => Record<string, unknown>;
  onRestore: (values: T) => void;
  debounceMs?: number;
}

export interface UseFormDraftResult {
  hasSavedDraft: boolean;
  savedAt: number | null;
  lastSavedAt: number | null;
  restoreDraft: () => void;
  discardDraft: () => void;
  clearDraft: () => void;
}

interface PendingDraft<T> {
  values: T;
  savedAt: number;
}

/**
 * Automatically persist non-empty form input to localStorage with debouncing,
 * flush pending edits on pagehide/beforeunload, and expose a restore/discard
 * flow when returning to an unfinished form.
 */
export function useFormDraft<T extends Record<string, unknown>>({
  draftKey,
  enabled,
  values,
  isDirty,
  isSubmitted,
  sanitize,
  prepareForSave,
  onRestore,
  debounceMs = 400,
}: UseFormDraftOptions<T>): UseFormDraftResult {
  const [pendingDraft, setPendingDraft] = useState<PendingDraft<T> | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const hasWrittenInSessionRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const sanitizeRef = useRef(sanitize);
  const prepareForSaveRef = useRef(prepareForSave);
  const onRestoreRef = useRef(onRestore);

  const valuesRef = useRef(values);
  const isDirtyRef = useRef(isDirty);
  const isSubmittedRef = useRef(isSubmitted);
  const enabledRef = useRef(enabled);
  const draftKeyRef = useRef(draftKey);

  sanitizeRef.current = sanitize;
  prepareForSaveRef.current = prepareForSave;
  onRestoreRef.current = onRestore;

  valuesRef.current = values;
  isDirtyRef.current = isDirty;
  isSubmittedRef.current = isSubmitted;
  enabledRef.current = enabled;
  draftKeyRef.current = draftKey;

  // Inspect localStorage for an existing draft whenever draftKey or enabled changes.
  useEffect(() => {
    hasWrittenInSessionRef.current = false;
    setLastSavedAt(null);

    if (!enabled) {
      setPendingDraft(null);
      return;
    }

    const stored = readFormDraft<Record<string, unknown>>(draftKey);
    if (!stored) {
      setPendingDraft(null);
      return;
    }

    const sanitized = sanitizeRef.current
      ? sanitizeRef.current(stored.values)
      : (stored.values as T);

    if (hasNonEmptyValues(sanitized)) {
      setPendingDraft({ values: sanitized, savedAt: stored.savedAt });
    } else {
      setPendingDraft(null);
    }
  }, [draftKey, enabled]);

  // Debounced auto-save while dirty, or cleanup if the user clears every field.
  useEffect(() => {
    if (!enabled || isSubmitted) return;

    if (isDirty) {
      setPendingDraft((prev) => (prev ? null : prev));
      pendingSaveRef.current = true;

      const timer = window.setTimeout(() => {
        pendingSaveRef.current = false;
        const payload = prepareForSaveRef.current
          ? prepareForSaveRef.current(values)
          : values;
        if (writeFormDraft(draftKey, payload)) {
          hasWrittenInSessionRef.current = true;
          setLastSavedAt(Date.now());
        }
      }, debounceMs);

      return () => window.clearTimeout(timer);
    }

    pendingSaveRef.current = false;

    // Only remove a draft when the user actively cleared fields in this session;
    // never wipe an un-restored pendingDraft on initial mount.
    if (hasWrittenInSessionRef.current) {
      const timer = window.setTimeout(() => {
        clearFormDraft(draftKey);
        hasWrittenInSessionRef.current = false;
        setLastSavedAt(null);
      }, debounceMs);

      return () => window.clearTimeout(timer);
    }
  }, [values, isDirty, enabled, isSubmitted, draftKey, debounceMs]);

  // Flush pending edits synchronously if the tab closes or refreshes before debounce fires.
  useEffect(() => {
    if (!enabled) return;

    const flush = () => {
      if (
        !enabledRef.current ||
        !isDirtyRef.current ||
        isSubmittedRef.current
      ) {
        return;
      }
      const payload = prepareForSaveRef.current
        ? prepareForSaveRef.current(valuesRef.current)
        : valuesRef.current;
      writeFormDraft(draftKeyRef.current, payload);
    };

    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      if (pendingSaveRef.current) {
        pendingSaveRef.current = false;
        flush();
      }
    };
  }, [enabled]);

  // Clear saved draft immediately once submission succeeds.
  useEffect(() => {
    if (!isSubmitted) return;
    pendingSaveRef.current = false;
    clearFormDraft(draftKey);
    hasWrittenInSessionRef.current = false;
    setPendingDraft(null);
    setLastSavedAt(null);
  }, [isSubmitted, draftKey]);

  const restoreDraft = useCallback(() => {
    if (!pendingDraft) return;
    onRestoreRef.current(pendingDraft.values);
    hasWrittenInSessionRef.current = true;
    setLastSavedAt(pendingDraft.savedAt);
    setPendingDraft(null);
  }, [pendingDraft]);

  const discardDraft = useCallback(() => {
    pendingSaveRef.current = false;
    clearFormDraft(draftKeyRef.current);
    hasWrittenInSessionRef.current = false;
    setPendingDraft(null);
    setLastSavedAt(null);
  }, []);

  return {
    hasSavedDraft: pendingDraft !== null,
    savedAt: pendingDraft?.savedAt ?? null,
    lastSavedAt,
    restoreDraft,
    discardDraft,
    clearDraft: discardDraft,
  };
}

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { PublicFormDTO, FormField, CommitteeRegistration, ImageAnswer } from "../types";
import CommitteeSelectorField from "./CommitteeSelectorField";
import { FormDraftBanner } from "../../../components";
import { useFormDraft } from "../../../hooks";
import {
  clearFormDraft,
  hasNonEmptyValues,
  sanitizeDynamicFormDraft,
  stripSensitiveDynamicFormValues,
} from "../../../lib/formDraftStorage";
import { uploadImageSigned } from "../../../service/upload";

interface DynamicFormProps {
  form: PublicFormDTO;
  onSubmit: (data: Record<string, unknown>) => Promise<void>;
  enableDraft?: boolean;
}

const ALLOWED_INPUT_TYPES = new Set([
  "text",
  "email",
  "tel",
  "number",
  "url",
  "password",
]);

const MAX_PATTERN_LENGTH = 200;

/**
 * Compile a backend-provided regex pattern defensively:
 * - caps length (ReDoS / payload bloat)
 * - rejects nested quantifiers, the classic catastrophic-backtracking shape
 * - never throws (invalid patterns fail closed  field rejected)
 */
function compilePattern(pattern: string): RegExp | null {
  if (pattern.length > MAX_PATTERN_LENGTH) return null;
  if (/(\+|\*|\{[^}]*\})[^+*{]*(\+|\*|\{[^}]*\})/.test(pattern)) return null;
  try {
    return new RegExp(pattern);
  } catch {
    return null;
  }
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
    obj.secureUrl.length > 0
  );
}

function toImageAnswer(value: {
  publicId: string;
  secureUrl: string;
  uploadedAt: string;
  assetId?: string;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
}): ImageAnswer {
  const answer: ImageAnswer = {
    publicId: value.publicId,
    secureUrl: value.secureUrl,
    uploadedAt: value.uploadedAt,
  };
  if (typeof value.assetId === "string" && value.assetId) {
    answer.assetId = value.assetId;
  }
  if (
    value.format === "jpg" ||
    value.format === "jpeg" ||
    value.format === "png" ||
    value.format === "webp"
  ) {
    answer.format = value.format;
  }
  if (typeof value.bytes === "number" && Number.isFinite(value.bytes)) {
    answer.bytes = value.bytes;
  }
  if (typeof value.width === "number" && Number.isFinite(value.width)) {
    answer.width = value.width;
  }
  if (typeof value.height === "number" && Number.isFinite(value.height)) {
    answer.height = value.height;
  }
  return answer;
}

type ImageUploadState = {
  status: "idle" | "selected" | "uploading" | "uploaded" | "error";
  progress: number;
  error?: string;
  fileName?: string;
};

const buildInitialValues = (fields: FormField[]): Record<string, unknown> => {
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.type === "checkbox" || field.type === "committeeSelector") {
      values[field.key] = [];
    } else if (field.type === "image") {
      values[field.key] = null;
    } else {
      values[field.key] = "";
    }
  }
  return values;
};

const DynamicForm = ({
  form,
  onSubmit,
  enableDraft = false,
}: DynamicFormProps) => {
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    buildInitialValues(form.fields),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [locked, setLocked] = useState(false);
  const [imageUploads, setImageUploads] = useState<Record<string, ImageUploadState>>({});
  const imageUploadRequestRef = useRef<Record<string, number>>({});

  const isDirty = hasNonEmptyValues(values);
  const {
    hasSavedDraft,
    savedAt,
    lastSavedAt,
    restoreDraft,
    discardDraft,
    clearDraft,
  } = useFormDraft({
    draftKey: `event:${form.slug}`,
    enabled: Boolean(enableDraft && form.submittable && !locked),
    values,
    isDirty,
    isSubmitted: success,
    sanitize: (raw) => sanitizeDynamicFormDraft(form.fields, raw),
    prepareForSave: (vals) => stripSensitiveDynamicFormValues(form.fields, vals),
    onRestore: (restored) => {
      setValues(restored);
      setFieldErrors({});
      setError(null);
      setImageUploads((prev) => {
        const next = { ...prev };
        for (const field of form.fields) {
          if (field.type === "image") {
            const restoredValue = restored[field.key];
            if (isImageAnswer(restoredValue)) {
              next[field.key] = { status: "uploaded", progress: 100 };
            } else {
              next[field.key] = { status: "idle", progress: 0 };
            }
          }
        }
        return next;
      });
    },
  });

  useEffect(() => {
    if (enableDraft && !form.submittable) {
      clearFormDraft(`event:${form.slug}`);
    }
  }, [enableDraft, form.submittable, form.slug]);

  const sortedFields = [...form.fields].sort((a, b) => a.order - b.order);
  const sortedSections = [...(form.sections ?? [])].sort(
    (a, b) => a.order - b.order,
  );
  const sectionKeySet = new Set(sortedSections.map((s) => s.key));
  const ungroupedFields = sortedFields.filter(
    (f) => !f.sectionKey || !sectionKeySet.has(f.sectionKey),
  );
  const hasActiveImageUpload = Object.values(imageUploads).some(
    (state) => state.status === "selected" || state.status === "uploading",
  );

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    const field = sortedFields.find((f) => f.key === name);
    if (!field) return;
    clearFieldError(name);

    if (field.type === "number") {
      setValues((prev) => ({
        ...prev,
        [name]: value === "" ? "" : Number(value),
      }));
    } else {
      setValues((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleCheckboxChange = (key: string, option: string) => {
    clearFieldError(key);
    setValues((prev) => {
      const current = (prev[key] as string[]) ?? [];
      const next = current.includes(option)
        ? current.filter((v) => v !== option)
        : [...current, option];
      return { ...prev, [key]: next };
    });
  };

  const handleCommitteeChange = (
    key: string,
    entries: CommitteeRegistration[],
  ) => {
    clearFieldError(key);
    setValues((prev) => ({ ...prev, [key]: entries }));
  };

  const handleImageSelect = async (
    field: FormField,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    // Allow re-selecting the same file later.
    e.target.value = "";
    if (!file) return;

    clearFieldError(field.key);
    setError(null);

    const requestId = (imageUploadRequestRef.current[field.key] ?? 0) + 1;
    imageUploadRequestRef.current[field.key] = requestId;

    setImageUploads((prev) => ({
      ...prev,
      [field.key]: { status: "selected", progress: 0, fileName: file.name },
    }));
    // Move to uploading immediately.
    setImageUploads((prev) => ({
      ...prev,
      [field.key]: { status: "uploading", progress: 0, fileName: file.name },
    }));
    setValues((prev) => ({ ...prev, [field.key]: null }));

    try {
      const confirmed = await uploadImageSigned({
        file,
        purpose: "form_image",
        formSlug: form.slug,
        fieldKey: field.key,
        onProgress: (progress) => {
          if (imageUploadRequestRef.current[field.key] !== requestId) return;
          setImageUploads((prev) => ({
            ...prev,
            [field.key]: {
              status: "uploading",
              progress: progress.percent,
              fileName: file.name,
            },
          }));
        },
      });

      if (imageUploadRequestRef.current[field.key] !== requestId) return;

      const answer = toImageAnswer(confirmed);
      setValues((prev) => ({ ...prev, [field.key]: answer }));
      setImageUploads((prev) => ({
        ...prev,
        [field.key]: { status: "uploaded", progress: 100, fileName: file.name },
      }));
    } catch (err) {
      if (imageUploadRequestRef.current[field.key] !== requestId) return;
      const message =
        err instanceof Error ? err.message : "Image upload failed. Please try again.";
      setValues((prev) => ({ ...prev, [field.key]: null }));
      setImageUploads((prev) => ({
        ...prev,
        [field.key]: { status: "error", progress: 0, fileName: file.name, error: message },
      }));
    }
  };

  const handleImageRemove = (key: string) => {
    imageUploadRequestRef.current[key] = (imageUploadRequestRef.current[key] ?? 0) + 1;
    setValues((prev) => ({ ...prev, [key]: null }));
    setImageUploads((prev) => ({
      ...prev,
      [key]: { status: "idle", progress: 0 },
    }));
    clearFieldError(key);
  };

  const validateField = (field: FormField, value: unknown): string | null => {
    if (field.required) {
      if (field.type === "committeeSelector") {
        if (!(value as CommitteeRegistration[]).length) {
          return field.errorMessages?.required || "This field is required.";
        }
      } else if (field.type === "checkbox") {
        if (!(value as string[]).length) {
          return field.errorMessages?.required || "This field is required.";
        }
      } else if (field.type === "image") {
        if (!isImageAnswer(value)) {
          return field.errorMessages?.required || "This field is required.";
        }
      } else if (value === "" || value == null) {
        return field.errorMessages?.required || "This field is required.";
      }
    }

    if (field.type === "image") {
      if (value == null) return null;
      if (!isImageAnswer(value)) {
        return "Please upload a valid image.";
      }
      return null;
    }

    if (field.validation && value !== "" && value != null) {
      if (field.type === "number") {
        const num = Number(value);
        if (!Number.isFinite(num)) {
          return field.errorMessages?.min || "Invalid number.";
        }
        if (field.validation.min != null && num < field.validation.min) {
          return (
            field.errorMessages?.min ||
            `Minimum value is ${field.validation.min}.`
          );
        }
        if (field.validation.max != null && num > field.validation.max) {
          return (
            field.errorMessages?.max ||
            `Maximum value is ${field.validation.max}.`
          );
        }
      } else if (field.type === "date") {
        // Compare dates as ISO strings (lexicographic = chronological),
        // never via Number() which yields NaN and silently passes.
        const str = String(value);
        const time = Date.parse(str);
        if (Number.isNaN(time)) {
          return "Invalid date.";
        }
        if (field.validation.min != null && str < String(field.validation.min)) {
          return (
            field.errorMessages?.min ||
            `Earliest date is ${field.validation.min}.`
          );
        }
        if (field.validation.max != null && str > String(field.validation.max)) {
          return (
            field.errorMessages?.max ||
            `Latest date is ${field.validation.max}.`
          );
        }
      }
      if (typeof value === "string") {
        if (
          field.validation.minLength != null &&
          value.length < field.validation.minLength
        ) {
          return (
            field.errorMessages?.minLength ||
            `Minimum length is ${field.validation.minLength}.`
          );
        }
        if (
          field.validation.maxLength != null &&
          value.length > field.validation.maxLength
        ) {
          return (
            field.errorMessages?.maxLength ||
            `Maximum length is ${field.validation.maxLength}.`
          );
        }
        if (field.validation.pattern) {
          const re = compilePattern(field.validation.pattern);
          if (!re) {
            return "Invalid field configuration. Please contact support.";
          }
          if (value.length > 2000 || !re.test(value)) {
            return field.errorMessages?.pattern || "Invalid format.";
          }
        }
      }
    }

    return null;
  };

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (hasActiveImageUpload) {
      setError("Please wait for image uploads to finish before submitting.");
      return;
    }
    setSubmitting(true);
    setError(null);

    const errors: Record<string, string> = {};
    for (const field of sortedFields) {
      const msg = validateField(field, values[field.key]);
      if (msg) errors[field.key] = msg;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSubmitting(false);
      return;
    }

    try {
      await onSubmit(values);
      clearDraft();
      setFieldErrors({});
      setSuccess(true);
    } catch (err: unknown) {
      const status = (err as Error & { status?: number }).status;
      let message =
        err instanceof Error
          ? err.message
          : "Submission failed. Please try again.";

      if (status === 409) {
        message = "You have already registered with this email.";
        setLocked(true);
      } else if (status === 410) {
        message = "Registration is closed.";
        setLocked(true);
      } else if (status === 403) {
        message = "Registration has not opened yet.";
        setLocked(true);
      } else if (status === 429) {
        message = "Too many attempts, try again later.";
      }

      if (status === 400 || status == null) {
        const apiFieldErrors: Record<string, string> = {};
        const parts = message.split("; ");
        for (const part of parts) {
          const colonIdx = part.indexOf(":");
          if (colonIdx > 0) {
            const key = part.substring(0, colonIdx).trim();
            if (sortedFields.some((f) => f.key === key)) {
              apiFieldErrors[key] = part
                .substring(colonIdx + 1)
                .trim()
                .slice(0, 300);
            }
          }
        }
        if (Object.keys(apiFieldErrors).length > 0) {
          setFieldErrors(apiFieldErrors);
          // Don't echo the raw backend message verbatim - it may contain
          // internals. Field-level messages above are enough.
          setError("Please review the highlighted fields.");
          return;
        }
        // Generic fallback for unparsed 400s (no internal leakage).
        message = "Submission failed. Please check your input and try again.";
      }
      setError(message.slice(0, 300));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="text-center py-8">
        <div className="w-14 h-14 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-500/20">
          <svg
            className="w-7 h-7"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h3 className="text-lg font-bold text-gray-800 mb-2">
          Registration Successful!
        </h3>
        <p className="text-gray-600 text-sm">
          Thank you for registering. We'll be in touch soon.
        </p>
      </div>
    );
  }

  if (!form.submittable) {
    let message = "Registration is not available at this time.";
    if (form.status === "closed") message = "This registration is closed.";
    else if (form.status === "draft")
      message = "This registration has not opened yet.";
    else if (form.capacityReached) message = "This registration is full.";

    return (
      <div className="text-center py-8">
        <div className="w-14 h-14 bg-amber-500/10 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4 border border-amber-500/20">
          <svg
            className="w-7 h-7"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>
        <p className="text-gray-600 text-sm font-medium">{message}</p>
      </div>
    );
  }

  const renderField = (field: FormField) => {
    const baseClass =
      "w-full border border-gray-300 rounded-lg p-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#05568D]/40 focus:border-[#05568D] transition duration-200";
    const imageValue = isImageAnswer(values[field.key])
      ? (values[field.key] as ImageAnswer)
      : null;
    const imageUpload = imageUploads[field.key];
    const imageStatus = imageUpload?.status ?? (imageValue ? "uploaded" : "idle");

    return (
      <div key={field.key}>
        <label className="text-sm font-semibold text-gray-700 mb-1.5 block">
          {field.label}{" "}
          {field.required && <span className="text-red-600">*</span>}
        </label>

        {field.type === "textarea" ? (
          <textarea
            name={field.key}
            required={field.required}
            placeholder={field.placeholder}
            value={(values[field.key] as string) ?? ""}
            onChange={handleChange}
            rows={4}
            minLength={field.validation?.minLength}
            maxLength={field.validation?.maxLength}
            className={`${baseClass} resize-none`}
          />
        ) : field.type === "select" ? (
          <select
            name={field.key}
            required={field.required}
            value={(values[field.key] as string) ?? ""}
            onChange={handleChange}
            className={`${baseClass} bg-white`}
          >
            <option value="">
              {field.placeholder || "Select an option"}
            </option>
            {field.optionGroups?.map((g) => (
              <optgroup key={g.title} label={g.title}>
                {g.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </optgroup>
            ))}
            {field.options
              .filter(
                (opt) => !field.optionGroups?.some((g) => g.options.includes(opt)),
              )
              .map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
          </select>
        ) : field.type === "radio" ? (
          <div className="flex flex-col gap-2 mt-1">
            {field.options.map((opt) => (
              <label
                key={opt}
                className="flex items-center gap-2 text-sm text-gray-700"
              >
                <input
                  type="radio"
                  name={field.key}
                  value={opt}
                  checked={values[field.key] === opt}
                  onChange={handleChange}
                  required={field.required}
                  className="text-[#05568D] focus:ring-[#05568D]/40"
                />
                {opt}
              </label>
            ))}
          </div>
        ) : field.type === "date" ? (
          <input
            type="date"
            name={field.key}
            required={field.required}
            placeholder={field.placeholder}
            value={(values[field.key] as string) ?? ""}
            onChange={handleChange}
            min={field.validation?.min}
            max={field.validation?.max}
            className={baseClass}
          />
        ) : field.type === "checkbox" ? (
          <div className="flex flex-col gap-2 mt-1">
            {field.options.map((opt) => (
              <label
                key={opt}
                className="flex items-center gap-2 text-sm text-gray-700"
              >
                <input
                  type="checkbox"
                  checked={((values[field.key] as string[]) ?? []).includes(
                    opt,
                  )}
                  onChange={() => handleCheckboxChange(field.key, opt)}
                  className="text-[#05568D] focus:ring-[#05568D]/40 rounded"
                />
                {opt}
              </label>
            ))}
          </div>
        ) : field.type === "committeeSelector" ? (
          <CommitteeSelectorField
            field={field}
            value={(values[field.key] as CommitteeRegistration[]) ?? []}
            onChange={(entries) =>
              handleCommitteeChange(field.key, entries)
            }
          />
        ) : field.type === "image" ? (
          <div className="space-y-3">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                void handleImageSelect(field, e);
              }}
              disabled={imageStatus === "uploading" || imageStatus === "selected"}
              className="block w-full text-sm text-gray-700 file:mr-4 file:rounded-lg file:border-0 file:bg-[#05568D]/10 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-[#05568D] hover:file:bg-[#05568D]/20 disabled:opacity-60"
            />

            {imageStatus === "uploading" || imageStatus === "selected" ? (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2">
                <div className="flex items-center justify-between gap-3 text-xs text-blue-700">
                  <span className="truncate">
                    {imageUpload?.fileName ? `Uploading ${imageUpload.fileName}...` : "Uploading image..."}
                  </span>
                  <span>{imageUpload?.progress ?? 0}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
                  <div
                    className="h-full rounded-full bg-[#05568D] transition-all duration-200"
                    style={{ width: `${imageUpload?.progress ?? 0}%` }}
                  />
                </div>
              </div>
            ) : null}

            {imageStatus === "uploaded" && imageValue ? (
              <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <img
                  src={imageValue.secureUrl}
                  alt={field.label}
                  className="h-20 w-20 rounded-md border border-emerald-200 object-cover bg-white"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-emerald-800">Image uploaded</p>
                  <p className="text-xs text-emerald-700 truncate">
                    {imageUpload?.fileName || imageValue.publicId}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleImageRemove(field.key)}
                    className="mt-2 text-xs font-semibold text-red-600 hover:text-red-700 underline underline-offset-2"
                  >
                    Remove image
                  </button>
                </div>
              </div>
            ) : null}

            {imageStatus === "error" && imageUpload?.error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {imageUpload.error}
              </div>
            ) : null}
          </div>
        ) : (
          <input
            type={
              ALLOWED_INPUT_TYPES.has(field.type) ? field.type : "text"
            }
            name={field.key}
            required={field.required}
            placeholder={field.placeholder}
            value={(values[field.key] as string | number) ?? ""}
            onChange={handleChange}
            minLength={field.validation?.minLength}
            maxLength={field.validation?.maxLength ?? 2000}
            pattern={
              field.validation?.pattern &&
              compilePattern(field.validation.pattern)
                ? field.validation.pattern
                : undefined
            }
            min={field.validation?.min}
            max={field.validation?.max}
            className={baseClass}
          />
        )}

        {field.helpText && (
          <p className="text-xs text-gray-500 mt-1">{field.helpText}</p>
        )}

        {fieldErrors[field.key] && (
          <p className="text-xs text-red-600 mt-1">
            {fieldErrors[field.key]}
          </p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {hasSavedDraft && savedAt !== null && (
        <FormDraftBanner
          savedAt={savedAt}
          onRestore={restoreDraft}
          onDiscard={discardDraft}
        />
      )}

      {ungroupedFields.map(renderField)}

      {sortedSections.map((section) => {
        const sectionFields = sortedFields.filter(
          (f) => f.sectionKey === section.key,
        );
        return (
          <div key={section.key} className="space-y-4 pt-4 border-t border-gray-200">
            <div>
              <h3 className="text-lg font-bold text-gray-900">
                {section.title}
              </h3>
              {section.description && (
                <p className="text-sm text-gray-500 mt-0.5">
                  {section.description}
                </p>
              )}
            </div>
            <div className="space-y-6">
              {sectionFields.map(renderField)}
            </div>
          </div>
        );
      })}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <div className="text-xs text-gray-500 min-h-[1rem]">
          {enableDraft && lastSavedAt !== null && isDirty && (
            <span>Draft saved locally</span>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting || locked || hasActiveImageUpload}
          className="bg-[#05568D] text-white px-8 py-2.5 rounded-full hover:bg-[#033e66] active:scale-95 transition-all duration-300 font-semibold shadow-md hover:shadow-lg w-full sm:w-auto disabled:opacity-50"
        >
          {submitting
            ? "Submitting..."
            : hasActiveImageUpload
              ? "Uploading image..."
              : locked
                ? "Registration Unavailable"
                : "Submit"}
        </button>
      </div>
    </form>
  );
};

export default DynamicForm;

// A labeled group of options for select-type fields (optgroup-style).
export interface FieldOptionGroup {
  title: string;
  options: string[];
}

export interface FormFieldValidation {
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  min?: number;
  max?: number;
}

export interface FormFieldErrorMessages {
  required?: string;
  pattern?: string;
  minLength?: string;
  maxLength?: string;
  min?: string;
  max?: string;
}

export interface CommitteeRegistration {
  section: string;
  committee: string;
  role: string;
}

export interface ImageAnswer {
  publicId: string;
  secureUrl: string;
  uploadedAt: string;
  assetId?: string;
  format?: "jpg" | "jpeg" | "png" | "webp";
  bytes?: number;
  width?: number;
  height?: number;
}

export interface FormField {
  key: string;
  type:
    | "text"
    | "email"
    | "tel"
    | "textarea"
    | "number"
    | "select"
    | "radio"
    | "checkbox"
    | "date"
    | "committeeSelector"
    | "image";
  label: string;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options: string[];
  // Optional labeled groups of options. Only supported for select fields.
  // Each group's options must be a subset of `options`.
  optionGroups?: FieldOptionGroup[];
  order: number;
  isSystem: boolean;
  validation?: FormFieldValidation;
  errorMessages?: FormFieldErrorMessages;
  // Optional reference to a section. When absent the field renders in
  // an implicit "ungrouped" block (appears before any sections).
  sectionKey?: string | null;
}

// -----------------------------------------------------------------------
// Section (organization-only, visual headers only)
// -----------------------------------------------------------------------

export interface FormSection {
  key: string;
  title: string;
  description?: string;
  order: number;
}

export interface CreateSectionInput {
  title: string;
  description?: string;
  order?: number;
}

export interface UpdateSectionInput {
  title?: string;
  description?: string;
  order?: number;
}

export type FormStatus = "draft" | "active" | "closed";

export interface PublicFormDTO {
  slug: string;
  title: string;
  description: string;
  status: FormStatus;
  opensAt: string | null;
  closesAt: string | null;
  fields: FormField[];
  sections: FormSection[];
  submittable: boolean;
  capacityReached: boolean;
}

export interface AdminFormDTO {
  slug: string;
  title: string;
  description: string;
  status: FormStatus;
  opensAt: string | null;
  closesAt: string | null;
  submissionLimit: number | null;
  currentSubmissionCount: number;
  fields: FormField[];
  sanityEventId?: string | null;
  createdAt: string;
  updatedAt: string;
  sections: FormSection[];
  uniqueness?: {
    identityFields: string[];
  };
}

export interface FormSubmission {
  formSlug: string;
  submitterEmail: string;
  data: Record<string, unknown>;
  submittedAt: string;
}

export interface SubmissionsResponse {
  submissions: FormSubmission[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ExportResponse {
  formTitle: string;
  columns: { key: string; label: string; isSystem: boolean }[];
  submissions: FormSubmission[];
  total: number;
}

export interface CreateFormInput {
  title: string;
  description?: string;
  opensAt?: string;
  closesAt?: string;
  submissionLimit?: number;
  sanityEventId?: string;
}

export interface UpdateFormInput {
  title?: string;
  description?: string;
  opensAt?: string;
  closesAt?: string;
  submissionLimit?: number;
}

export interface AddFieldInput {
  type: FormField["type"];
  label: string;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  optionGroups?: FieldOptionGroup[];
  validation?: FormFieldValidation;
  errorMessages?: FormFieldErrorMessages;
  // New fields are unsectioned by default; section assignment happens later.
  sectionKey?: never; // intentionally absent — use UpdateField to assign
}

export interface UpdateFieldInput {
  label?: string;
  placeholder?: string;
  helpText?: string;
  options?: string[];
  optionGroups?: FieldOptionGroup[];
  order?: number;
  validation?: FormFieldValidation;
  errorMessages?: FormFieldErrorMessages;
  // Assign field to a section (or clear it to unassign).
  // null/undefined removes section assignment; a valid sectionKey assigns it.
  sectionKey?: string | null;
}

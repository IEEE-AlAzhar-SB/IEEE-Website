import { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { GoPlus } from "react-icons/go";
import { LuArrowLeft } from "react-icons/lu";
import {
  FiEdit3,
  FiTrash2,
  FiArrowUp,
  FiArrowDown,
  FiDownload,
  FiCopy,
  FiCheck,
} from "react-icons/fi";
import { useEventByIdQuery } from "../hooks";
import { toFriendlyErrorMessage } from "../lib/apiError";
import {
  DynamicForm,
  FormStatusBadge,
  FormSettingsModal,
  FieldBuilderModal,
  SubmissionsTable,
  useFormDetailQuery,
  useUpdateForm,
  useUpdateFormStatus,
  useAddField,
  useUpdateField,
  useDeleteField,
  useReorderFields,
  useAddSection,
  useUpdateSection,
  useDeleteSection,
  useReorderSections,
  useSubmissionsQuery,
  type PublicFormDTO,
  type FormField,
  type AddFieldInput,
  type UpdateFieldInput,
  type FormSection,
} from "../features/forms";
import { getExportData } from "../features/forms/service/forms";
import { ErrorBanner, ToastNotification } from "../components";

function FormDetailDashboard() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [slugCopied, setSlugCopied] = useState(false);

  const copySlug = () => {
    if (!form) return;
    navigator.clipboard
      .writeText(form.slug)
      .then(() => {
        setSlugCopied(true);
        setTimeout(() => setSlugCopied(false), 1500);
      })
      .catch(() => {});
  };

  const {
    data: form,
    isLoading,
    isError,
    error,
    refetch,
  } = useFormDetailQuery(slug ?? "");

  const { data: linkedEvent } = useEventByIdQuery(form?.sanityEventId ?? "", {
    enabled: !!form?.sanityEventId,
  });

  const updateFormMutation = useUpdateForm(slug ?? "");
  const updateStatusMutation = useUpdateFormStatus(slug ?? "");
  const addFieldMutation = useAddField(slug ?? "");
  const updateFieldMutation = useUpdateField(slug ?? "");
  const deleteFieldMutation = useDeleteField(slug ?? "");
  const reorderFieldsMutation = useReorderFields(slug ?? "");
  const addSectionMutation = useAddSection(slug ?? "");
  const updateSectionMutation = useUpdateSection(slug ?? "");
  const deleteSectionMutation = useDeleteSection(slug ?? "");
  const reorderSectionsMutation = useReorderSections(slug ?? "");

  const [submissionsPage, setSubmissionsPage] = useState(1);
  const {
    data: submissionsData,
    isLoading: submissionsLoading,
    isError: submissionsError,
  } = useSubmissionsQuery(slug ?? "", submissionsPage, 5);

  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [isFieldModalOpen, setIsFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<FormField | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const [deletingFieldKey, setDeletingFieldKey] = useState<string | null>(null);

  // Section management UI state (allowed even when form has submissions)
  const [isAddingSection, setIsAddingSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [newSectionDescription, setNewSectionDescription] = useState("");
  const [editingSectionKey, setEditingSectionKey] = useState<string | null>(null);
  const [editSectionTitle, setEditSectionTitle] = useState("");
  const [editSectionDescription, setEditSectionDescription] = useState("");
  const [deletingSectionKey, setDeletingSectionKey] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const sortedFields = useMemo(() => {
    if (!form) return [];
    return [...form.fields].sort((a, b) => a.order - b.order);
  }, [form?.fields]);

  const sections = useMemo(() => {
    if (!form) return [] as FormSection[];
    return [...(form.sections ?? [])].sort((a, b) => a.order - b.order);
  }, [form?.sections]);

  // Group sorted fields by section for rendering.
  const fieldsBySection = useMemo(() => {
    const sectionFields = new Map<string, FormField[]>();
    const ungrouped: FormField[] = [];
    if (!form) return { ungrouped, sections: sectionFields };

    const validSectionKeys = new Set(sections.map((s) => s.key));
    for (const field of sortedFields) {
      if (field.sectionKey && validSectionKeys.has(field.sectionKey)) {
        const existing = sectionFields.get(field.sectionKey) ?? [];
        existing.push(field);
        sectionFields.set(field.sectionKey, existing);
      } else {
        ungrouped.push(field);
      }
    }
    return { ungrouped, sections: sectionFields };
  }, [form, sortedFields, sections]);

  const nonSystemFieldCount = useMemo(() => {
    if (!form) return 0;
    return form.fields.filter((f) => !f.isSystem).length;
  }, [form?.fields]);

  const linkedEventName = linkedEvent?.title ?? null;

  const handleStatusChange = (status: "active" | "closed") => {
    updateStatusMutation.mutate(status, {
      onError: (err) => {
        setToast({
          message: toFriendlyErrorMessage(err) || "Failed to update status.",
          type: "error",
        });
      },
    });
  };

  const handleSettingsSubmit = (data: Parameters<typeof updateFormMutation.mutate>[0]) => {
    updateFormMutation.mutate(data, {
      onSuccess: () => {
        setIsSettingsModalOpen(false);
        setSettingsError(null);
      },
      onError: (err) => {
        setSettingsError(
          toFriendlyErrorMessage(err) || "Failed to update form.",
        );
      },
    });
  };

  const handleAddField = (input: AddFieldInput) => {
    addFieldMutation.mutate(input, {
      onSuccess: () => {
        setIsFieldModalOpen(false);
        setFieldError(null);
      },
      onError: (err) => {
        setFieldError(toFriendlyErrorMessage(err) || "Failed to add field.");
      },
    });
  };

  const handleUpdateField = (input: UpdateFieldInput) => {
    if (!editingField) return;
    updateFieldMutation.mutate(
      { fieldKey: editingField.key, input },
      {
        onSuccess: () => {
          setIsFieldModalOpen(false);
          setEditingField(null);
          setFieldError(null);
        },
        onError: (err) => {
          setFieldError(
            toFriendlyErrorMessage(err) || "Failed to update field.",
          );
        },
      },
    );
  };

  const handleDeleteField = (fieldKey: string) => {
    deleteFieldMutation.mutate(fieldKey, {
      onSuccess: () => {
        setDeletingFieldKey(null);
      },
      onError: (err) => {
        setToast({
          message: toFriendlyErrorMessage(err) || "Failed to delete field.",
          type: "error",
        });
        setDeletingFieldKey(null);
      },
    });
  };

  const handleReorderInGroup = (
    groupFields: FormField[],
    fieldKey: string,
    direction: "up" | "down",
  ) => {
    const groupIdx = groupFields.findIndex((f) => f.key === fieldKey);
    if (groupIdx === -1) return;
    const targetGroupIdx = direction === "up" ? groupIdx - 1 : groupIdx + 1;
    if (targetGroupIdx < 0 || targetGroupIdx >= groupFields.length) return;

    const targetKey = groupFields[targetGroupIdx].key;
    const keys = sortedFields.map((f) => f.key);
    const idxA = keys.indexOf(fieldKey);
    const idxB = keys.indexOf(targetKey);
    if (idxA === -1 || idxB === -1) return;

    const newKeys = [...keys];
    [newKeys[idxA], newKeys[idxB]] = [newKeys[idxB], newKeys[idxA]];
    reorderFieldsMutation.mutate(newKeys, {
      onError: (err) => {
        setToast({
          message: toFriendlyErrorMessage(err) || "Failed to reorder fields.",
          type: "error",
        });
      },
    });
  };

  const handleAssignSection = (fieldKey: string, sectionKey: string) => {
    updateFieldMutation.mutate(
      { fieldKey, input: { sectionKey: sectionKey || null } },
      {
        onError: (err) => {
          setToast({
            message:
              toFriendlyErrorMessage(err) || "Failed to update field section.",
            type: "error",
          });
        },
      },
    );
  };

  const handleAddSection = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSectionTitle.trim();
    if (!title) return;
    const description = newSectionDescription.trim();
    addSectionMutation.mutate(
      {
        title,
        ...(description ? { description } : {}),
      },
      {
        onSuccess: () => {
          setIsAddingSection(false);
          setNewSectionTitle("");
          setNewSectionDescription("");
        },
        onError: (err) => {
          setToast({
            message: toFriendlyErrorMessage(err) || "Failed to add section.",
            type: "error",
          });
        },
      },
    );
  };

  const handleUpdateSection = (e: React.FormEvent, sectionKey: string) => {
    e.preventDefault();
    const title = editSectionTitle.trim();
    if (!title) return;
    const description = editSectionDescription.trim();
    updateSectionMutation.mutate(
      {
        sectionKey,
        input: {
          title,
          description,
        },
      },
      {
        onSuccess: () => {
          setEditingSectionKey(null);
          setEditSectionTitle("");
          setEditSectionDescription("");
        },
        onError: (err) => {
          setToast({
            message:
              toFriendlyErrorMessage(err) || "Failed to update section.",
            type: "error",
          });
        },
      },
    );
  };

  const handleDeleteSection = (sectionKey: string) => {
    deleteSectionMutation.mutate(sectionKey, {
      onSuccess: () => {
        setDeletingSectionKey(null);
      },
      onError: (err) => {
        setToast({
          message: toFriendlyErrorMessage(err) || "Failed to delete section.",
          type: "error",
        });
        setDeletingSectionKey(null);
      },
    });
  };

  const handleReorderSection = (
    sectionKey: string,
    direction: "up" | "down",
  ) => {
    const keys = sections.map((s) => s.key);
    const idx = keys.indexOf(sectionKey);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= keys.length) return;
    const newKeys = [...keys];
    [newKeys[idx], newKeys[swapIdx]] = [newKeys[swapIdx], newKeys[idx]];
    reorderSectionsMutation.mutate(newKeys, {
      onError: (err) => {
        setToast({
          message:
            toFriendlyErrorMessage(err) || "Failed to reorder sections.",
          type: "error",
        });
      },
    });
  };

  const handleExport = async () => {
    if (!slug) return;
    try {
      const exportData = await getExportData(slug);
      const headerRow = exportData.columns.map((c: { key: string; label: string; isSystem: boolean }) => c.label);
      const rows = exportData.submissions.map((sub: { data: Record<string, unknown> }) =>
        exportData.columns.map((col: { key: string }) => {
          const val = sub.data[col.key];
          if (val === undefined || val === null) return "";
          if (Array.isArray(val)) {
            return val
              .map((item) => {
                if (typeof item === "object" && item !== null) {
                  const obj = item as Record<string, unknown>;
                  return [obj.section, obj.committee, obj.role]
                    .filter((part): part is string => typeof part === "string" && part.length > 0)
                    .join(" > ");
                }
                return String(item);
              })
              .join(", ");
          }
          if (typeof val === "object") {
            const obj = val as Record<string, unknown>;
            if (typeof obj.secureUrl === "string" && obj.secureUrl) {
              return obj.secureUrl;
            }
            if (typeof obj.publicId === "string" && obj.publicId) {
              return obj.publicId;
            }
            return JSON.stringify(val);
          }
          return String(val);
        }),
      );
      const csvContent = [headerRow, ...rows]
        .map((row: string[]) => row.map((cell: string) => `"${cell.replace(/"/g, '""')}"`).join(","))
        .join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${exportData.formTitle || slug}_submissions.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setToast({ message: "Failed to export submissions.", type: "error" });
    }
  };

  const publicForm: PublicFormDTO | null = useMemo(() => {
    if (!form) return null;
    return {
      slug: form.slug,
      title: form.title,
      description: form.description,
      status: form.status,
      opensAt: form.opensAt,
      closesAt: form.closesAt,
      fields: form.fields,
      sections: form.sections ?? [],
      submittable: true,
      capacityReached: false,
    };
  }, [form]);

  const handlePreviewSubmit = async () => {
    setToast({
      message: "This is a preview \u2014 submissions are not saved.",
      type: "success",
    });
  };

  if (isLoading) {
    const renderFieldRow = (
    field: FormField,
    idx: number,
    groupFields: FormField[],
  ) => {
    const isDeleting = deletingFieldKey === field.key;
    return (
      <div
        key={field.key}
        className="flex flex-col sm:flex-row sm:items-center gap-3 bg-[#0F172A] border border-slate-800 rounded-xl px-4 py-3"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="flex flex-col gap-0.5 shrink-0">
            <button
              onClick={() => handleReorderInGroup(groupFields, field.key, "up")}
              disabled={idx === 0 || reorderFieldsMutation.isPending}
              className="p-0.5 text-slate-500 hover:text-white transition disabled:opacity-30 disabled:cursor-not-allowed"
              title="Move up"
            >
              <FiArrowUp size={14} />
            </button>
            <button
              onClick={() =>
                handleReorderInGroup(groupFields, field.key, "down")
              }
              disabled={
                idx === groupFields.length - 1 ||
                reorderFieldsMutation.isPending
              }
              className="p-0.5 text-slate-500 hover:text-white transition disabled:opacity-30 disabled:cursor-not-allowed"
              title="Move down"
            >
              <FiArrowDown size={14} />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm text-white font-medium truncate">
                {field.label}
              </span>
              <span className="px-1.5 py-0.5 bg-slate-700/50 text-slate-400 text-[10px] font-semibold rounded uppercase">
                {field.type}
              </span>
              {field.isSystem && (
                <span className="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 text-[10px] font-semibold rounded">
                  System
                </span>
              )}
              {field.required && !field.isSystem && (
                <span className="px-1.5 py-0.5 bg-red-500/10 text-red-400 text-[10px] font-semibold rounded">
                  Required
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Key: {field.key}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-end">
          {sections.length > 0 && (
            <select
              value={field.sectionKey ?? ""}
              onChange={(e) => handleAssignSection(field.key, e.target.value)}
              disabled={updateFieldMutation.isPending}
              aria-label={`Section for ${field.label}`}
              className="px-2.5 py-1.5 bg-[#1E293B] border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-blue-500 disabled:opacity-50"
            >
              <option value="">Ungrouped</option>
              {sections.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          {!field.isSystem && (
            <button
              onClick={() => {
                setEditingField(field);
                setFieldError(null);
                setIsFieldModalOpen(true);
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition"
              title="Edit field"
            >
              <FiEdit3 size={14} />
            </button>
          )}

          {!field.isSystem &&
            !hasSubmissions &&
            (isDeleting ? (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleDeleteField(field.key)}
                  disabled={deleteFieldMutation.isPending}
                  className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold rounded-lg transition disabled:opacity-50"
                >
                  {deleteFieldMutation.isPending ? "..." : "Yes"}
                </button>
                <button
                  onClick={() => setDeletingFieldKey(null)}
                  className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-[11px] font-semibold rounded-lg transition"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                onClick={() => setDeletingFieldKey(field.key)}
                className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg transition"
                title="Delete field"
              >
                <FiTrash2 size={14} />
              </button>
            ))}
        </div>
      </div>
    );
  };

  return (
      <main className="p-4 md:p-10 max-w-7xl mx-auto w-full space-y-8 animate-in fade-in duration-200">
        <div className="space-y-4">
          <div className="h-8 bg-slate-700/50 rounded w-64 animate-pulse" />
          <div className="h-4 bg-slate-700/50 rounded w-40 animate-pulse" />
        </div>
        <div className="bg-[#1E293B] p-6 rounded-2xl border border-slate-700/50 animate-pulse space-y-4">
          <div className="h-5 bg-slate-700/50 rounded w-48" />
          <div className="grid grid-cols-2 gap-4">
            <div className="h-4 bg-slate-700/50 rounded" />
            <div className="h-4 bg-slate-700/50 rounded" />
            <div className="h-4 bg-slate-700/50 rounded" />
            <div className="h-4 bg-slate-700/50 rounded" />
          </div>
        </div>
        <div className="bg-[#1E293B] p-6 rounded-2xl border border-slate-700/50 animate-pulse space-y-4">
          <div className="h-5 bg-slate-700/50 rounded w-32" />
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 bg-slate-700/50 rounded" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (isError || !form) {
    const renderFieldRow = (
    field: FormField,
    idx: number,
    groupFields: FormField[],
  ) => {
    const isDeleting = deletingFieldKey === field.key;
    return (
      <div
        key={field.key}
        className="flex flex-col sm:flex-row sm:items-center gap-3 bg-[#0F172A] border border-slate-800 rounded-xl px-4 py-3"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="flex flex-col gap-0.5 shrink-0">
            <button
              onClick={() => handleReorderInGroup(groupFields, field.key, "up")}
              disabled={idx === 0 || reorderFieldsMutation.isPending}
              className="p-0.5 text-slate-500 hover:text-white transition disabled:opacity-30 disabled:cursor-not-allowed"
              title="Move up"
            >
              <FiArrowUp size={14} />
            </button>
            <button
              onClick={() =>
                handleReorderInGroup(groupFields, field.key, "down")
              }
              disabled={
                idx === groupFields.length - 1 ||
                reorderFieldsMutation.isPending
              }
              className="p-0.5 text-slate-500 hover:text-white transition disabled:opacity-30 disabled:cursor-not-allowed"
              title="Move down"
            >
              <FiArrowDown size={14} />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm text-white font-medium truncate">
                {field.label}
              </span>
              <span className="px-1.5 py-0.5 bg-slate-700/50 text-slate-400 text-[10px] font-semibold rounded uppercase">
                {field.type}
              </span>
              {field.isSystem && (
                <span className="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 text-[10px] font-semibold rounded">
                  System
                </span>
              )}
              {field.required && !field.isSystem && (
                <span className="px-1.5 py-0.5 bg-red-500/10 text-red-400 text-[10px] font-semibold rounded">
                  Required
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Key: {field.key}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-end">
          {sections.length > 0 && (
            <select
              value={field.sectionKey ?? ""}
              onChange={(e) => handleAssignSection(field.key, e.target.value)}
              disabled={updateFieldMutation.isPending}
              aria-label={`Section for ${field.label}`}
              className="px-2.5 py-1.5 bg-[#1E293B] border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-blue-500 disabled:opacity-50"
            >
              <option value="">Ungrouped</option>
              {sections.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          {!field.isSystem && (
            <button
              onClick={() => {
                setEditingField(field);
                setFieldError(null);
                setIsFieldModalOpen(true);
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition"
              title="Edit field"
            >
              <FiEdit3 size={14} />
            </button>
          )}

          {!field.isSystem &&
            !hasSubmissions &&
            (isDeleting ? (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleDeleteField(field.key)}
                  disabled={deleteFieldMutation.isPending}
                  className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold rounded-lg transition disabled:opacity-50"
                >
                  {deleteFieldMutation.isPending ? "..." : "Yes"}
                </button>
                <button
                  onClick={() => setDeletingFieldKey(null)}
                  className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-[11px] font-semibold rounded-lg transition"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                onClick={() => setDeletingFieldKey(field.key)}
                className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg transition"
                title="Delete field"
              >
                <FiTrash2 size={14} />
              </button>
            ))}
        </div>
      </div>
    );
  };

  return (
      <main className="p-4 md:p-10 max-w-7xl mx-auto w-full space-y-8 animate-in fade-in duration-200">
        <button
          onClick={() => navigate("/dashboard/forms")}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition"
        >
          <LuArrowLeft size={16} /> Back to Forms
        </button>
        <ErrorBanner
          message={
            error ? toFriendlyErrorMessage(error) : "Failed to load form details."
          }
          onRetry={refetch}
        />
      </main>
    );
  }

  const hasSubmissions = form.currentSubmissionCount > 0;

  const renderFieldRow = (
    field: FormField,
    idx: number,
    groupFields: FormField[],
  ) => {
    const isDeleting = deletingFieldKey === field.key;
    return (
      <div
        key={field.key}
        className="flex flex-col sm:flex-row sm:items-center gap-3 bg-[#0F172A] border border-slate-800 rounded-xl px-4 py-3"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="flex flex-col gap-0.5 shrink-0">
            <button
              onClick={() => handleReorderInGroup(groupFields, field.key, "up")}
              disabled={idx === 0 || reorderFieldsMutation.isPending}
              className="p-0.5 text-slate-500 hover:text-white transition disabled:opacity-30 disabled:cursor-not-allowed"
              title="Move up"
            >
              <FiArrowUp size={14} />
            </button>
            <button
              onClick={() =>
                handleReorderInGroup(groupFields, field.key, "down")
              }
              disabled={
                idx === groupFields.length - 1 ||
                reorderFieldsMutation.isPending
              }
              className="p-0.5 text-slate-500 hover:text-white transition disabled:opacity-30 disabled:cursor-not-allowed"
              title="Move down"
            >
              <FiArrowDown size={14} />
            </button>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm text-white font-medium truncate">
                {field.label}
              </span>
              <span className="px-1.5 py-0.5 bg-slate-700/50 text-slate-400 text-[10px] font-semibold rounded uppercase">
                {field.type}
              </span>
              {field.isSystem && (
                <span className="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 text-[10px] font-semibold rounded">
                  System
                </span>
              )}
              {field.required && !field.isSystem && (
                <span className="px-1.5 py-0.5 bg-red-500/10 text-red-400 text-[10px] font-semibold rounded">
                  Required
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Key: {field.key}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-end">
          {sections.length > 0 && (
            <select
              value={field.sectionKey ?? ""}
              onChange={(e) => handleAssignSection(field.key, e.target.value)}
              disabled={updateFieldMutation.isPending}
              aria-label={`Section for ${field.label}`}
              className="px-2.5 py-1.5 bg-[#1E293B] border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-blue-500 disabled:opacity-50"
            >
              <option value="">Ungrouped</option>
              {sections.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.title}
                </option>
              ))}
            </select>
          )}

          {!field.isSystem && (
            <button
              onClick={() => {
                setEditingField(field);
                setFieldError(null);
                setIsFieldModalOpen(true);
              }}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition"
              title="Edit field"
            >
              <FiEdit3 size={14} />
            </button>
          )}

          {!field.isSystem &&
            !hasSubmissions &&
            (isDeleting ? (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleDeleteField(field.key)}
                  disabled={deleteFieldMutation.isPending}
                  className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold rounded-lg transition disabled:opacity-50"
                >
                  {deleteFieldMutation.isPending ? "..." : "Yes"}
                </button>
                <button
                  onClick={() => setDeletingFieldKey(null)}
                  className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-[11px] font-semibold rounded-lg transition"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                onClick={() => setDeletingFieldKey(field.key)}
                className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg transition"
                title="Delete field"
              >
                <FiTrash2 size={14} />
              </button>
            ))}
        </div>
      </div>
    );
  };

  return (
    <main className="p-4 md:p-10 max-w-7xl mx-auto w-full space-y-8 animate-in fade-in duration-200">
      <div
        className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition cursor-pointer"
        onClick={() => navigate("/dashboard/forms")}
      >
        <LuArrowLeft size={16} /> Back to Forms
      </div>

      {/* Header & Status Controls */}
      <header className="pb-4 border-b border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
              {form.title}
              <FormStatusBadge status={form.status} />
            </h1>
            <p className="text-slate-400 text-sm mt-1 flex items-center gap-2">
              <span>/{form.slug}</span>
              <button
                type="button"
                onClick={copySlug}
                title="Copy form slug to paste into the Sanity event's formSlug field"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs transition cursor-pointer"
              >
                {slugCopied ? (
                  <>
                    <FiCheck size={12} className="text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <FiCopy size={12} /> Copy slug
                  </>
                )}
              </button>
            </p>
          </div>
          <div className="flex items-center gap-3">
            {form.status === "draft" && (
              <button
                onClick={() => handleStatusChange("active")}
                disabled={nonSystemFieldCount === 0 || updateStatusMutation.isPending}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-xl shadow-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {updateStatusMutation.isPending ? "Activating..." : "Activate"}
              </button>
            )}
            {form.status === "active" && (
              <button
                onClick={() => handleStatusChange("closed")}
                disabled={updateStatusMutation.isPending}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-xl shadow-lg transition disabled:opacity-50"
              >
                {updateStatusMutation.isPending ? "Closing..." : "Close"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Metadata Card */}
      <div className="bg-[#1E293B] p-6 rounded-2xl border border-slate-700/50">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Form Details</h2>
          <button
            onClick={() => {
              setSettingsError(null);
              setIsSettingsModalOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium rounded-xl transition"
          >
            <FiEdit3 size={14} /> Edit
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Title</p>
            <p className="text-sm text-white mt-1">{form.title}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Description</p>
            <p className="text-sm text-slate-300 mt-1">{form.description || "—"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Opens At</p>
            <p className="text-sm text-slate-300 mt-1">
              {form.opensAt ? new Date(form.opensAt).toLocaleString() : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Closes At</p>
            <p className="text-sm text-slate-300 mt-1">
              {form.closesAt ? new Date(form.closesAt).toLocaleString() : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Submission Limit</p>
            <p className="text-sm text-slate-300 mt-1">
              {form.submissionLimit != null ? form.submissionLimit : "Unlimited"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Submissions</p>
            <p className="text-sm text-slate-300 mt-1">{form.currentSubmissionCount}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs font-semibold text-slate-400 uppercase">Linked Event</p>
            <p className="text-sm text-slate-300 mt-1">{linkedEventName || "None"}</p>
          </div>
        </div>
      </div>

      {/* Fields & Sections */}
      <div className="bg-[#1E293B] p-6 rounded-2xl border border-slate-700/50 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Fields & Sections</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Organize fields into visual sections. Section changes and field ordering are always allowed.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsAddingSection((prev) => !prev)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold rounded-xl border border-slate-700 transition"
            >
              <GoPlus size={16} /> Add Section
            </button>
            <button
              onClick={() => {
                setEditingField(null);
                setFieldError(null);
                setIsFieldModalOpen(true);
              }}
              disabled={hasSubmissions}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-xl shadow-lg shadow-blue-500/10 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <GoPlus size={16} /> Add Field
            </button>
          </div>
        </div>

        {hasSubmissions && (
          <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2">
            Structural field additions and deletions are disabled because this form has submissions. You can still manage sections, assign fields to sections, and reorder fields.
          </p>
        )}

        {isAddingSection && (
          <form
            onSubmit={handleAddSection}
            className="bg-[#0F172A] border border-slate-700 rounded-xl p-4 space-y-3"
          >
            <h3 className="text-sm font-semibold text-white">New Section</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={newSectionTitle}
                onChange={(e) => setNewSectionTitle(e.target.value)}
                placeholder="Section title (e.g. Personal Information)"
                maxLength={120}
                required
                className="px-3 py-2 bg-[#1E293B] border border-slate-600 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                value={newSectionDescription}
                onChange={(e) => setNewSectionDescription(e.target.value)}
                placeholder="Optional description"
                maxLength={500}
                className="px-3 py-2 bg-[#1E293B] border border-slate-600 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsAddingSection(false);
                  setNewSectionTitle("");
                  setNewSectionDescription("");
                }}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addSectionMutation.isPending || !newSectionTitle.trim()}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
              >
                {addSectionMutation.isPending ? "Adding..." : "Create Section"}
              </button>
            </div>
          </form>
        )}

        {sortedFields.length === 0 && sections.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            No fields yet. Add a field to get started.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Render ungrouped fields first (no sectionKey) */}
            {fieldsBySection.ungrouped.length > 0 && (
              <div className="border border-slate-700/50 rounded-xl p-4 space-y-3 bg-slate-900/30">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Ungrouped
                  </h3>
                  <span className="text-xs text-slate-500">
                    {fieldsBySection.ungrouped.length}{" "}
                    {fieldsBySection.ungrouped.length === 1 ? "field" : "fields"}
                  </span>
                </div>
                <div className="space-y-2">
                  {fieldsBySection.ungrouped.map((field, idx) =>
                    renderFieldRow(field, idx, fieldsBySection.ungrouped),
                  )}
                </div>
              </div>
            )}

            {/* Render sections with their fields */}
            {sections.map((section, sectionIdx) => {
              const sectionFields = fieldsBySection.sections.get(section.key) ?? [];
              const isEditingThisSection = editingSectionKey === section.key;
              const isDeletingThisSection = deletingSectionKey === section.key;

              return (
                <div
                  key={section.key}
                  className="border border-slate-700/60 rounded-xl p-4 space-y-3 bg-slate-900/40"
                >
                  {isEditingThisSection ? (
                    <form
                      onSubmit={(e) => handleUpdateSection(e, section.key)}
                      className="space-y-2 bg-[#0F172A] border border-slate-700 rounded-lg p-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editSectionTitle}
                          onChange={(e) => setEditSectionTitle(e.target.value)}
                          placeholder="Section title"
                          maxLength={120}
                          required
                          className="px-3 py-1.5 bg-[#1E293B] border border-slate-600 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          value={editSectionDescription}
                          onChange={(e) =>
                            setEditSectionDescription(e.target.value)
                          }
                          placeholder="Optional description"
                          maxLength={500}
                          className="px-3 py-1.5 bg-[#1E293B] border border-slate-600 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSectionKey(null)}
                          className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg transition"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={
                            updateSectionMutation.isPending ||
                            !editSectionTitle.trim()
                          }
                          className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
                        >
                          {updateSectionMutation.isPending ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white">
                          {section.title}
                        </h3>
                        {section.description && (
                          <p className="text-xs text-slate-400 mt-0.5">
                            {section.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() =>
                            handleReorderSection(section.key, "up")
                          }
                          disabled={
                            sectionIdx === 0 ||
                            reorderSectionsMutation.isPending
                          }
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition disabled:opacity-30 disabled:cursor-not-allowed"
                          title="Move section up"
                        >
                          <FiArrowUp size={13} />
                        </button>
                        <button
                          onClick={() =>
                            handleReorderSection(section.key, "down")
                          }
                          disabled={
                            sectionIdx === sections.length - 1 ||
                            reorderSectionsMutation.isPending
                          }
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition disabled:opacity-30 disabled:cursor-not-allowed"
                          title="Move section down"
                        >
                          <FiArrowDown size={13} />
                        </button>
                        <button
                          onClick={() => {
                            setEditingSectionKey(section.key);
                            setEditSectionTitle(section.title);
                            setEditSectionDescription(
                              section.description ?? "",
                            );
                          }}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition"
                          title="Edit section"
                        >
                          <FiEdit3 size={13} />
                        </button>
                        {isDeletingThisSection ? (
                          <div className="flex items-center gap-1 ml-1">
                            <span className="text-[11px] text-slate-400">
                              Unassign fields?
                            </span>
                            <button
                              onClick={() => handleDeleteSection(section.key)}
                              disabled={deleteSectionMutation.isPending}
                              className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold rounded-lg transition disabled:opacity-50"
                            >
                              {deleteSectionMutation.isPending
                                ? "..."
                                : "Yes"}
                            </button>
                            <button
                              onClick={() => setDeletingSectionKey(null)}
                              className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-300 text-[11px] font-semibold rounded-lg transition"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setDeletingSectionKey(section.key)}
                            className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg transition"
                            title="Delete section"
                          >
                            <FiTrash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {sectionFields.length > 0 ? (
                      sectionFields.map((field, idx) =>
                        renderFieldRow(field, idx, sectionFields),
                      )
                    ) : (
                      <p className="text-xs text-slate-500 italic py-2">
                        No fields in this section. Use a field's section selector to move it here.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Submissions Section */}
      <div className="bg-[#1E293B] p-6 rounded-2xl border border-slate-700/50">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-white">Submissions</h2>
          <button
            onClick={handleExport}
            disabled={!submissionsData || submissionsData.submissions.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium rounded-xl transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FiDownload size={14} /> Export CSV
          </button>
        </div>
        <SubmissionsTable
          data={submissionsData}
          isLoading={submissionsLoading}
          isError={submissionsError}
          errorMessage="Failed to load submissions."
          currentPage={submissionsPage}
          onPageChange={setSubmissionsPage}
        />
      </div>

      {/* Live Visitor Preview */}
      {publicForm && (
        <div className="bg-[#1E293B] p-6 rounded-2xl border border-slate-700/50">
          <div className="mb-4">
            <h2 className="text-lg font-bold text-white">Visitor Preview</h2>
            <p className="text-slate-400 text-sm mt-1">
              This is what visitors see on the event page.
            </p>
          </div>
          <div className="bg-white rounded-xl p-6">
            <DynamicForm form={publicForm} onSubmit={handlePreviewSubmit} />
          </div>
        </div>
      )}

      {/* Modals */}
      <FormSettingsModal
        isOpen={isSettingsModalOpen}
        isEditing={true}
        form={form}
        isPending={updateFormMutation.isPending}
        errorMessage={settingsError}
        onClose={() => {
          setIsSettingsModalOpen(false);
          setSettingsError(null);
        }}
        onSubmit={handleSettingsSubmit}
      />

      <FieldBuilderModal
        isOpen={isFieldModalOpen}
        isEditing={!!editingField}
        field={editingField}
        sections={sections}
        isPending={addFieldMutation.isPending || updateFieldMutation.isPending}
        errorMessage={fieldError}
        onClose={() => {
          setIsFieldModalOpen(false);
          setEditingField(null);
          setFieldError(null);
        }}
        onAdd={handleAddField}
        onUpdate={handleUpdateField}
      />

      <ToastNotification
        message={toast?.message ?? null}
        type={toast?.type ?? "error"}
        onClose={() => setToast(null)}
      />
    </main>
  );
}

export default FormDetailDashboard;


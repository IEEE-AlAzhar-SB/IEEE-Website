import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  addField,
  updateField,
  deleteField,
  reorderFields,
  addSection,
  updateSection,
  deleteSection,
  reorderSections,
} from "../service/forms";
import { queryKeys } from "../../../lib/queryKeys";
import {
  AddFieldInput,
  UpdateFieldInput,
  CreateSectionInput,
  UpdateSectionInput,
} from "../types";

export const useAddField = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AddFieldInput) => addField(slug, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

export const useUpdateField = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      fieldKey,
      input,
    }: {
      fieldKey: string;
      input: UpdateFieldInput;
    }) => updateField(slug, fieldKey, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

export const useDeleteField = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (fieldKey: string) => deleteField(slug, fieldKey),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

export const useReorderFields = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderedKeys: string[]) => reorderFields(slug, orderedKeys),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

export const useAddSection = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSectionInput) => addSection(slug, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

export const useUpdateSection = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      sectionKey,
      input,
    }: {
      sectionKey: string;
      input: UpdateSectionInput;
    }) => updateSection(slug, sectionKey, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

export const useDeleteSection = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sectionKey: string) => deleteSection(slug, sectionKey),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

export const useReorderSections = (slug: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderedKeys: string[]) => reorderSections(slug, orderedKeys),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.forms.bySlug(slug) });
    },
  });
};

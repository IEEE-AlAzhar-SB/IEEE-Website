import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createBoardMember,
  updateBoardMember,
  deleteBoardMember,
  type UpdateBoardMemberInput,
} from "../../service/board";
import { queryKeys } from "../../lib/queryKeys";

type BoardMemberLike = {
  id?: string;
  _id?: string;
  name?: string;
  bio?: string;
  position?: string;
  memberType?: string;
  track?: string;
  gender?: string;
  linkedin_url?: string;
  boardYear?: number;
  [key: string]: unknown;
};

type BoardCache = BoardMemberLike[] | Record<string, BoardMemberLike[]>;

function isBoardMemberLike(value: unknown): value is BoardMemberLike {
  return typeof value === "object" && value !== null;
}

function matchesMember(item: unknown, id: string): boolean {
  if (!isBoardMemberLike(item)) return false;
  return item.id === id || item._id === id;
}

function getOptimisticValues(
  body: UpdateBoardMemberInput,
): Partial<BoardMemberLike> {
  const optimisticValues: Partial<BoardMemberLike> = {};

  if (body.name !== undefined) optimisticValues.name = body.name;
  if (body.bio !== undefined) optimisticValues.bio = body.bio;
  if (body.position !== undefined) optimisticValues.position = body.position;
  if (body.memberType !== undefined) optimisticValues.memberType = body.memberType;
  if (body.track !== undefined) optimisticValues.track = body.track;
  if (body.gender !== undefined) optimisticValues.gender = body.gender;
  if (body.linkedin_url !== undefined)
    optimisticValues.linkedin_url = body.linkedin_url;
  if (body.boardYear !== undefined) {
    optimisticValues.boardYear = Number(body.boardYear);
  }

  return optimisticValues;
}

export const useCreateBoardMember = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createBoardMember,
    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.board.all,
        exact: false,
      });
      const previous = queryClient.getQueriesData({
        queryKey: queryKeys.board.all,
        exact: false,
      });
      return { previous };
    },
    onError: (_, __, context) => {
      context?.previous?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey as unknown[], data);
      });
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.board.all,
        exact: false,
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.boardYears.all });
    },
  });
};

export const useUpdateBoardMember = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateBoardMember,
    onMutate: async (variables) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.board.all,
        exact: false,
      });
      const previous = queryClient.getQueriesData({
        queryKey: queryKeys.board.all,
        exact: false,
      });

      // Optimistic patch: merge body fields onto the existing cached item(s)
      try {
        const { id, body } = variables;
        const optimisticValues = getOptimisticValues(body);

        const queries = queryClient.getQueriesData<BoardCache>({
          queryKey: queryKeys.board.all,
          exact: false,
        });

        queries.forEach(([qKey, cached]) => {
          if (!cached) return;

          if (Array.isArray(cached)) {
            queryClient.setQueryData<BoardCache>(qKey, (old) => {
              if (!Array.isArray(old)) return old;
              return old.map((item) =>
                matchesMember(item, id) ? { ...item, ...optimisticValues } : item,
              );
            });
            return;
          }

          if (typeof cached === "object") {
            queryClient.setQueryData<BoardCache>(qKey, (old) => {
              if (!old || Array.isArray(old) || typeof old !== "object") return old;
              const copy: Record<string, BoardMemberLike[]> = { ...old };

              let foundMember: BoardMemberLike | null = null;
              let originalCategory = "";

              for (const k of Object.keys(copy)) {
                const bucket = copy[k];
                if (!Array.isArray(bucket)) continue;
                const index = bucket.findIndex((item) => matchesMember(item, id));
                if (index !== -1) {
                  foundMember = { ...bucket[index] };
                  originalCategory = k;
                  copy[k] = bucket.filter((item) => !matchesMember(item, id));
                  break;
                }
              }

              if (foundMember) {
                const updatedMember: BoardMemberLike = {
                  ...foundMember,
                  ...optimisticValues,
                };
                const targetCategory =
                  typeof optimisticValues.memberType === "string" &&
                  optimisticValues.memberType.length > 0
                    ? optimisticValues.memberType
                    : originalCategory;

                if (Array.isArray(copy[targetCategory])) {
                  copy[targetCategory] = [...copy[targetCategory], updatedMember];
                } else if (originalCategory && Array.isArray(copy[originalCategory])) {
                  copy[originalCategory] = [
                    ...copy[originalCategory],
                    updatedMember,
                  ];
                }
              }

              return copy;
            });
          }
        });
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error(
            "[board-mutation][update][onMutate] optimistic patch error",
            err,
          );
        }
      }

      return { previous };
    },

    onError: (err, _variables, context) => {
      // Never log mutation variables: they contain member PII.
      if (import.meta.env.DEV) {
        console.error("[useUpdateBoardMember][onError] Mutation failed.", err);
      }
      context?.previous?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey as unknown[], data);
      });
    },
    onSuccess: async (data, variables) => {
      try {
        const payload = data as Record<string, unknown> | undefined;
        const updatedMemberCandidate =
          (payload?.data as unknown) ??
          (payload?.member as unknown) ??
          (payload?.boardMember as unknown) ??
          data;
        const updatedMember = isBoardMemberLike(updatedMemberCandidate)
          ? updatedMemberCandidate
          : null;
        const memberId =
          variables?.id || updatedMember?.id || updatedMember?._id;

        if (memberId) {
          const queries = queryClient.getQueriesData<BoardCache>({
            queryKey: queryKeys.board.all,
            exact: false,
          });
          const patchedKeys: unknown[] = [];

          queries.forEach(([qKey, cached]) => {
            let replacedCount = 0;
            if (Array.isArray(cached)) {
              const next = cached.map((item) => {
                if (matchesMember(item, memberId) && updatedMember) {
                  replacedCount++;
                  return { ...item, ...updatedMember };
                }
                return item;
              });
              if (replacedCount > 0) {
                queryClient.setQueryData(qKey, next);
                patchedKeys.push(qKey);
              }
              return;
            }

            if (cached && typeof cached === "object") {
              const next: Record<string, BoardMemberLike[]> = { ...cached };
              Object.keys(next).forEach((k) => {
                const bucket = next[k];
                if (!Array.isArray(bucket)) return;
                next[k] = bucket.map((item) => {
                  if (matchesMember(item, memberId) && updatedMember) {
                    replacedCount++;
                    return { ...item, ...updatedMember };
                  }
                  return item;
                });
              });
              if (replacedCount > 0) {
                queryClient.setQueryData(qKey, next);
                patchedKeys.push(qKey);
              }
            }
          });

          // Immediately refetch the specific queries we patched to ensure fresh authoritative data
          for (const k of patchedKeys) {
            try {
              await queryClient.refetchQueries({
                queryKey: k as readonly unknown[],
                exact: true,
              });
            } catch (refErr) {
              if (import.meta.env.DEV) {
                console.error(
                  "[board-mutation][update][onSuccess] refetch error",
                  refErr,
                );
              }
            }
          }
        } else {
          if (import.meta.env.DEV) {
            console.warn(
              "[useUpdateBoardMember][onSuccess] No memberId found, skipping manual cache patching.",
            );
          }
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error(
            "[board-mutation][update][onSuccess] patch cache error",
            err,
          );
        }
      }
      // Invalidate to trigger fresh refetches for any remaining entries
      queryClient.invalidateQueries({
        queryKey: queryKeys.board.all,
        exact: false,
      });
      // If an update changes the member's boardYear, ensure years list is refreshed
      queryClient.invalidateQueries({ queryKey: queryKeys.boardYears.all });
    },
  });
};

export const useDeleteBoardMember = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteBoardMember,
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.board.all,
        exact: false,
      });
      const previous = queryClient.getQueriesData({
        queryKey: queryKeys.board.all,
        exact: false,
      });

      // Optimistically remove the member from the cache
      try {
        const queries = queryClient.getQueriesData<BoardCache>({
          queryKey: queryKeys.board.all,
          exact: false,
        });

        queries.forEach(([qKey, cached]) => {
          if (!cached) return;

          if (Array.isArray(cached)) {
            queryClient.setQueryData<BoardCache>(qKey, (old) => {
              if (!Array.isArray(old)) return old;
              return old.filter((item) => !matchesMember(item, id));
            });
            return;
          }

          if (typeof cached === "object") {
            queryClient.setQueryData<BoardCache>(qKey, (old) => {
              if (!old || Array.isArray(old) || typeof old !== "object") return old;
              const copy: Record<string, BoardMemberLike[]> = { ...old };
              Object.keys(copy).forEach((k) => {
                const bucket = copy[k];
                if (Array.isArray(bucket)) {
                  copy[k] = bucket.filter((item) => !matchesMember(item, id));
                }
              });
              return copy;
            });
          }
        });
      } catch (err) {
        if (import.meta.env.DEV) {
          console.error(
            "[board-mutation][delete][onMutate] optimistic delete error",
            err,
          );
        }
      }

      return { previous };
    },
    onError: (_, __, context) => {
      context?.previous?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey as unknown[], data);
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.board.all,
        exact: false,
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.boardYears.all });
    },
  });
};



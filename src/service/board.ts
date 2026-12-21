import { throwIfNotOk } from "../lib/apiError";

interface BoardQueryParams {
  yearFrom: string;
  yearTo?: string;
  memberType: string;
  position?: string;
  track?: string;
}

export interface BoardAvatarRef {
  publicId: string;
  secureUrl?: string;
}

export interface CreateBoardMemberInput {
  name: string;
  email?: string;
  bio: string;
  position: string;
  memberType: string;
  track?: string;
  gender: "male" | "female";
  linkedin_url?: string;
  boardYear: number;
  avatar?: BoardAvatarRef;
}

export type UpdateBoardMemberInput = Partial<
  Omit<CreateBoardMemberInput, "avatar">
> & {
  avatar?: BoardAvatarRef;
};

interface CreateMemberDTO {
  body: CreateBoardMemberInput;
}

interface DeleteMemberDTO {
  id: string;
}

interface UpdateMemberDTO {
  id: string;
  body: UpdateBoardMemberInput;
}

export type MemberType = "officers" | "operation" | "technical" | "branding";

export interface BoardMetaResponse {
  memberTypes: MemberType[];
  genders: ("male" | "female")[];
  allowedPositionsByType: Record<string, string[]>;
  allowedTracksByType: Record<string, string[]>;
  technicalTrackGroups: Record<string, string[]>;
}

export const fetchBoardMeta = async (): Promise<BoardMetaResponse> => {
  const res = await fetch(`/api/v1/board/meta`);
  await throwIfNotOk(res);
  const json = await res.json();
  return json.data;
};

export const fetchBoard = async (params: BoardQueryParams) => {
  const searchParams = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined) as [
      string,
      string,
    ][],
  );

  const res = await fetch(`/api/v1/board?${searchParams}`);
  await throwIfNotOk(res);
  const json = await res.json();
  return json.data ?? json;
};

export const fetchBoardYears = async () => {
  const res = await fetch(`/api/v1/board/years`);
  await throwIfNotOk(res);
  const json = await res.json();
  return (json.data?.years ?? json.years) as string[];
};

export const createBoardMember = async ({ body }: CreateMemberDTO) => {
  const res = await fetch(`/api/v1/board`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await throwIfNotOk(res);
  const json = await res.json();
  return json;
};

export const updateBoardMember = async ({ id, body }: UpdateMemberDTO) => {
  const res = await fetch(`/api/v1/board/${encodeURIComponent(id)}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await throwIfNotOk(res);
  const json = await res.json();
  return json;
};

export const deleteBoardMember = async ({ id }: DeleteMemberDTO) => {
  const res = await fetch(`/api/v1/board/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });

  await throwIfNotOk(res);

  if (res.status === 204) return;
  const json = await res.json();
  return json;
};

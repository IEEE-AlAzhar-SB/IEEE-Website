import { throwIfNotOk } from "../lib/apiError";

interface Committee {
  _id: string;
  name: string;
  type: string;
  description: string;
  logo: { asset: { url: string } };
  year: number;
}

export interface GroupedCommitteesResponse {
  technical: {
    "cs-fundamentals": Committee[];
    "software-development": Committee[];
    "systems-and-data": Committee[];
    engineering: Committee[];
  };
  operation: Committee[];
  branding: Committee[];
}

export const getCommittees = async (
  year?: number,
): Promise<GroupedCommitteesResponse> => {
  const url =
    year !== undefined
      ? `/api/v1/committees?year=${encodeURIComponent(String(year))}`
      : `/api/v1/committees`;
  const res = await fetch(url);
  await throwIfNotOk(res);
  const json = await res.json();
  return json.data ?? json;
};

export const getCommitteeYears = async (): Promise<number[]> => {
  const res = await fetch(`/api/v1/committees/years`);
  await throwIfNotOk(res);
  const json = await res.json();
  const data = json.data ?? json;
  return Array.isArray(data) ? (data as number[]) : [];
};

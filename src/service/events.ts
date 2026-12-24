import { throwIfNotOk } from "../lib/apiError";

interface Speaker {
  name: string;
  title: string;
  photo?: Image;
}

interface Image {
  asset: { url: string };
}

export type EventLocation = "online" | "offline" | "hybrid";

export type EventsYearFilter = "all" | "latest" | "unknown" | number;

export interface VenueDetails {
  mapLink?: string;
  note?: string;
}

export interface SanityEvent {
  _id: string;
  title: string;
  slug: { current: string };
  startDate: string;
  endDate: string;
  startDateSecondV?: string;
  endDateSecondV?: string;
  location?: EventLocation | string;
  venueDetails?: VenueDetails | null;
  subtitle?: string;
  registrationLink?: string;
  coverImage?: Image;
  speakers?: Speaker[];
  memories?: { photo: Image }[];
  formSlug?: string | null;
  year: number | "unknown";
}

export interface EventsYearsResponse {
  years: number[];
  hasUnknown: boolean;
}

export const getEvents = async (
  year?: EventsYearFilter,
): Promise<SanityEvent[]> => {
  const url =
    year !== undefined
      ? `/api/v1/events?year=${encodeURIComponent(String(year))}`
      : `/api/v1/events`;
  const res = await fetch(url);
  await throwIfNotOk(res);
  const json = await res.json();
  return (json.data ?? json) as SanityEvent[];
};

export const getEventYears = async (): Promise<EventsYearsResponse> => {
  const res = await fetch(`/api/v1/events/years`);
  await throwIfNotOk(res);
  const json = await res.json();
  const data = json.data ?? json;
  if (!data || typeof data !== "object") {
    return { years: [], hasUnknown: false };
  }
  return {
    years: Array.isArray(data.years) ? (data.years as number[]) : [],
    hasUnknown: Boolean(data.hasUnknown),
  };
};

export const getEventById = async (id: string): Promise<SanityEvent> => {
  const res = await fetch(`/api/v1/events/${encodeURIComponent(id)}`);
  await throwIfNotOk(res);
  const json = await res.json();
  return (json.data ?? json) as SanityEvent;
};

export const getEventBySlug = async (slug: string): Promise<SanityEvent> => {
  const res = await fetch(`/api/v1/events/slug/${encodeURIComponent(slug)}`);
  await throwIfNotOk(res);
  const json = await res.json();
  return (json.data ?? json) as SanityEvent;
};

import { useQuery } from "@tanstack/react-query";
import { getEvents } from "../../service/events";
import type { EventsYearFilter } from "../../service/events";
import { queryKeys } from "../../lib/queryKeys";

export const useEventsQuery = (
  year: EventsYearFilter = "all",
  options?: { enabled?: boolean },
) => {
  return useQuery({
    queryKey: queryKeys.events.list(year),
    queryFn: () => getEvents(year),
    staleTime: 1000 * 60 * 15, // events change less often, cache longer
    enabled: options?.enabled,
  });
};

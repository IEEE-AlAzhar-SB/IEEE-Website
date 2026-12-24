import { useQuery } from "@tanstack/react-query";
import { getEventYears } from "../../service/events";
import { queryKeys } from "../../lib/queryKeys";

export const useEventYearsQuery = () => {
  return useQuery({
    queryKey: queryKeys.events.years,
    queryFn: getEventYears,
    staleTime: 1000 * 60 * 15,
  });
};

import { useQuery } from "@tanstack/react-query";
import { getCommitteeYears } from "../../service/committees";
import { queryKeys } from "../../lib/queryKeys";

export const useCommitteeYearsQuery = () => {
  return useQuery({
    queryKey: queryKeys.committees.years,
    queryFn: getCommitteeYears,
    staleTime: 1000 * 60 * 15,
  });
};

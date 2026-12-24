import { useQuery } from "@tanstack/react-query";
import { getCommittees } from "../../service/committees";
import { queryKeys } from "../../lib/queryKeys";

export const useCommitteesQuery = (year?: number) => {
  return useQuery({
    queryKey: queryKeys.committees.list(year),
    queryFn: () => getCommittees(year),
    staleTime: 1000 * 60 * 15, // committees change less often, cache longer
  });
};

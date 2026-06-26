import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCompanyPlanStatus, hasFeature } from "@/lib/features.functions";

export function usePlanStatus(companyId: string | null | undefined) {
  const fn = useServerFn(getCompanyPlanStatus);
  return useQuery({
    queryKey: ["plan-status", companyId],
    queryFn: () => fn({ data: { companyId: companyId as string } }),
    enabled: !!companyId,
    staleTime: 60_000,
  });
}

export function useFeature(companyId: string | null | undefined, key: string) {
  const fn = useServerFn(hasFeature);
  const q = useQuery({
    queryKey: ["feature", companyId, key],
    queryFn: () => fn({ data: { companyId: companyId as string, key } }),
    enabled: !!companyId,
    staleTime: 60_000,
  });
  return { enabled: !!q.data?.ok, isLoading: q.isLoading };
}

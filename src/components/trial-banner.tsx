import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getCompanyPlanStatus } from "@/lib/features.functions";

async function findMyCompanyId(): Promise<string | null> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) return null;
  const { data: owned } = await supabase.from("companies").select("id").eq("owner_id", uid).maybeSingle();
  if (owned?.id) return owned.id as string;
  const { data: mem } = await supabase.from("company_members").select("company_id").eq("user_id", uid).maybeSingle();
  return (mem?.company_id as string) ?? null;
}

export function TrialBanner() {
  const [companyId, setCompanyId] = useState<string | null>(null);
  useEffect(() => { findMyCompanyId().then(setCompanyId); }, []);
  const fn = useServerFn(getCompanyPlanStatus);
  const { data } = useQuery({
    queryKey: ["plan-status-banner", companyId],
    queryFn: () => fn({ data: { companyId: companyId as string } }),
    enabled: !!companyId,
    staleTime: 60_000,
  });

  if (!data) return null;

  if (data.quota_locked_at) {
    return (
      <div className="border-b border-amber-200 bg-amber-50 text-amber-900">
        <div className="container-editorial py-2 text-sm flex items-center justify-between gap-4">
          <span>⚠ Your account is over the {data.plan_name} plan limits. Some actions are paused until you upgrade or reduce usage.</span>
          <a href="/dashboard/billing" className="font-medium underline">Manage billing</a>
        </div>
      </div>
    );
  }

  if (data.trial_expired) {
    return (
      <div className="border-b border-rose-200 bg-rose-50 text-rose-900">
        <div className="container-editorial py-2 text-sm flex items-center justify-between gap-4">
          <span>Your free trial of {data.plan_name} has ended.</span>
          <a href="/dashboard/billing" className="font-medium underline">Choose a plan</a>
        </div>
      </div>
    );
  }

  if (data.trial_days_left != null && data.trial_days_left <= 14 && data.status === "trialing") {
    return (
      <div className="border-b border-sky-200 bg-sky-50 text-sky-900">
        <div className="container-editorial py-2 text-sm flex items-center justify-between gap-4">
          <span>{data.trial_days_left} day{data.trial_days_left === 1 ? "" : "s"} left in your {data.plan_name} trial.</span>
          <a href="/dashboard/billing" className="font-medium underline">Add billing</a>
        </div>
      </div>
    );
  }

  return null;
}

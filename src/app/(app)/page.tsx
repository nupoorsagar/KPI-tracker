import { CompanyPulseBoard } from "@/components/pulse/company-pulse-board";
import { loadPulseData } from "@/lib/data";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CompanyPulsePage() {
  const [{ user }, data] = await Promise.all([getCurrentUser(), loadPulseData()]);
  return <CompanyPulseBoard data={data} currentUserId={user!.id} />;
}

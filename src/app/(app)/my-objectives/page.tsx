import { redirect } from "next/navigation";
import { MyObjectives } from "@/components/objectives/my-objectives";
import { loadMyWorkspace } from "@/lib/data";
import { getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MyObjectivesPage() {
  const { user } = await getCurrentUser();
  if (!user) redirect("/login");
  const data = await loadMyWorkspace(user.id);
  return <MyObjectives data={data} currentUserId={user.id} />;
}

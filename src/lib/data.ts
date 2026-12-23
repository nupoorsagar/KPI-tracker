import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Objective, Profile, Project, TaskFeedRow } from "@/lib/types/database";
import type { FeedTask } from "@/lib/types/feed";

export type { FeedTask };

function narrow(rows: TaskFeedRow[] | null): FeedTask[] {
  return (rows ?? [])
    .filter((r): r is TaskFeedRow & { id: string; objective_id: string; owner_id: string } =>
      !!r.id && !!r.objective_id && !!r.owner_id,
    )
    .map((r) => ({
      ...r,
      status: r.status ?? "todo",
      is_private: !!r.is_private,
      position: r.position ?? 0,
    }));
}

export type PulseData = {
  profiles: Profile[];
  projects: Project[];
  objectives: Objective[];
  tasks: FeedTask[];
};

/**
 * Everything goes through RLS with the caller's session. tasks_feed returns
 * NULL title/notes for other people's private tasks, so nothing confidential
 * reaches the client bundle.
 */
export async function loadPulseData(): Promise<PulseData> {
  const supabase = await createClient();

  const [profiles, projects, objectives] = await Promise.all([
    supabase.from("profiles").select("*").order("full_name"),
    supabase.from("projects").select("*").order("name"),
    supabase.from("objectives").select("*").eq("status", "active").order("created_at"),
  ]);

  const objectiveIds = (objectives.data ?? []).map((o) => o.id);
  const tasks = objectiveIds.length
    ? await supabase
        .from("tasks_feed")
        .select("*")
        .in("objective_id", objectiveIds)
        .order("position")
    : { data: [] as TaskFeedRow[], error: null };

  const firstError = profiles.error ?? projects.error ?? objectives.error ?? tasks.error;
  if (firstError) throw new Error(`Failed to load Company Pulse: ${firstError.message}`);

  return {
    // CHECK constraints guarantee the narrowed literal types.
    profiles: (profiles.data ?? []) as Profile[],
    projects: (projects.data ?? []) as Project[],
    objectives: (objectives.data ?? []) as Objective[],
    tasks: narrow(tasks.data as TaskFeedRow[] | null),
  };
}

export type MyWorkspaceData = {
  projects: Project[];
  objectives: Objective[];
  tasks: FeedTask[];
};

export async function loadMyWorkspace(userId: string): Promise<MyWorkspaceData> {
  const supabase = await createClient();

  const [projects, objectives, tasks] = await Promise.all([
    supabase.from("projects").select("*").eq("owner_id", userId).order("created_at"),
    supabase.from("objectives").select("*").eq("owner_id", userId).order("created_at"),
    supabase.from("tasks_feed").select("*").eq("owner_id", userId).order("position"),
  ]);

  const firstError = projects.error ?? objectives.error ?? tasks.error;
  if (firstError) throw new Error(`Failed to load your objectives: ${firstError.message}`);

  return {
    projects: (projects.data ?? []) as Project[],
    objectives: (objectives.data ?? []) as Objective[],
    tasks: narrow(tasks.data as TaskFeedRow[] | null),
  };
}

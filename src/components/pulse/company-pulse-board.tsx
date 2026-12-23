"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Lock, Search, X } from "lucide-react";
import { EmptyState, ProgressBar, ProjectBadge } from "@/components/shared";
import { TaskRow } from "@/components/tasks/task-row";
import { Input } from "@/components/ui/input";
import { useCompanyPulseRealtime } from "@/hooks/use-company-pulse-realtime";
import type { PulseData } from "@/lib/data";
import type { Objective, Profile, Project } from "@/lib/types/database";
import type { FeedTask } from "@/lib/types/feed";
import { cn, displayName, initials } from "@/lib/utils";

const NO_PROJECT = "__none__";
const NO_DEPARTMENT = "__none__";

type ObjectiveWithTasks = Objective & { tasks: FeedTask[] };
type OwnerGroup = {
  profile: Profile;
  objectives: ObjectiveWithTasks[];
  done: number;
  total: number;
  privateCount: number;
};

export function CompanyPulseBoard({ data, currentUserId }: { data: PulseData; currentUserId: string }) {
  useCompanyPulseRealtime();

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [departments, setDepartments] = useState<Set<string>>(new Set());
  const [projectFilter, setProjectFilter] = useState<Set<string>>(new Set());

  const projectsById = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  const profilesById = useMemo(() => new Map(data.profiles.map((p) => [p.id, p])), [data.profiles]);

  const tasksByObjective = useMemo(() => {
    const map = new Map<string, FeedTask[]>();
    for (const t of data.tasks) {
      const list = map.get(t.objective_id) ?? [];
      list.push(t);
      map.set(t.objective_id, list);
    }
    return map;
  }, [data.tasks]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    let hasNone = false;
    const ownersWithObjectives = new Set(data.objectives.map((o) => o.owner_id));
    for (const p of data.profiles) {
      if (!ownersWithObjectives.has(p.id)) continue;
      if (p.department) set.add(p.department);
      else hasNone = true;
    }
    const list = [...set].sort().map((d) => ({ value: d, label: d }));
    if (hasNone) list.push({ value: NO_DEPARTMENT, label: "No department" });
    return list;
  }, [data.profiles, data.objectives]);

  const projectOptions = useMemo(() => {
    const used = new Set(data.objectives.map((o) => o.project_id ?? NO_PROJECT));
    const list: { value: string; label: string; project?: Project }[] = data.projects
      .filter((p) => used.has(p.id))
      .map((p) => ({ value: p.id, label: p.name, project: p }));
    if (used.has(NO_PROJECT)) list.push({ value: NO_PROJECT, label: "Standalone" });
    return list;
  }, [data.projects, data.objectives]);

  const groups = useMemo<OwnerGroup[]>(() => {
    const q = deferredQuery.trim().toLowerCase();
    const byOwner = new Map<string, OwnerGroup>();

    for (const objective of data.objectives) {
      const profile = profilesById.get(objective.owner_id);
      if (!profile) continue;

      const dept = profile.department ?? NO_DEPARTMENT;
      if (departments.size && !departments.has(dept)) continue;
      const proj = objective.project_id ?? NO_PROJECT;
      if (projectFilter.size && !projectFilter.has(proj)) continue;

      const tasks = tasksByObjective.get(objective.id) ?? [];
      const project = objective.project_id ? projectsById.get(objective.project_id) : undefined;

      if (q) {
        // Private titles are null here, so search can never reveal them.
        const haystack = [
          displayName(profile),
          profile.email,
          profile.department ?? "",
          objective.title,
          project?.name ?? "",
          ...tasks.map((t) => t.title ?? ""),
        ]
          .join(" \u0000 ")
          .toLowerCase();
        if (!haystack.includes(q)) continue;
      }

      const group =
        byOwner.get(profile.id) ??
        ({ profile, objectives: [], done: 0, total: 0, privateCount: 0 } satisfies OwnerGroup);
      group.objectives.push({ ...objective, tasks });
      group.total += tasks.length;
      group.done += tasks.filter((t) => t.status === "done").length;
      group.privateCount += tasks.filter((t) => t.is_private).length;
      byOwner.set(profile.id, group);
    }

    return [...byOwner.values()].sort((a, b) => {
      if (a.profile.id === currentUserId) return -1;
      if (b.profile.id === currentUserId) return 1;
      return displayName(a.profile).localeCompare(displayName(b.profile));
    });
  }, [data.objectives, profilesById, projectsById, tasksByObjective, deferredQuery, departments, projectFilter, currentUserId]);

  const totals = useMemo(() => {
    const t = data.tasks.length;
    const d = data.tasks.filter((x) => x.status === "done").length;
    return { objectives: data.objectives.length, tasks: t, pct: t ? Math.round((100 * d) / t) : 0 };
  }, [data.tasks, data.objectives]);

  const filtersActive = query || departments.size || projectFilter.size;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Company Pulse</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {totals.objectives} active objectives · {totals.tasks} tasks · {totals.pct}% done
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, objectives, tasks"
            className="pl-8"
            aria-label="Search"
          />
        </div>
      </div>

      <div className="space-y-2">
        {departmentOptions.length > 0 && (
          <ChipRow
            label="Department"
            options={departmentOptions}
            selected={departments}
            onChange={setDepartments}
          />
        )}
        {projectOptions.length > 0 && (
          <ChipRow
            label="Project"
            options={projectOptions}
            selected={projectFilter}
            onChange={setProjectFilter}
          />
        )}
        {filtersActive ? (
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
            onClick={() => {
              setQuery("");
              setDepartments(new Set());
              setProjectFilter(new Set());
            }}
          >
            <X className="size-3" /> Clear filters
          </button>
        ) : null}
      </div>

      {groups.length === 0 ? (
        data.objectives.length === 0 ? (
          <EmptyState title="No active objectives yet">
            Add yours on the{" "}
            <Link href="/my-objectives" className="underline">
              My objectives
            </Link>{" "}
            page.
          </EmptyState>
        ) : (
          <EmptyState title="Nothing matches those filters" />
        )
      ) : (
        <LayoutGroup>
          <motion.div layout className="space-y-8">
            <AnimatePresence initial={false}>
              {groups.map((g) => (
                <OwnerSection
                  key={g.profile.id}
                  group={g}
                  isMe={g.profile.id === currentUserId}
                  currentUserId={currentUserId}
                  projectsById={projectsById}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        </LayoutGroup>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------

function ChipRow({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: { value: string; label: string; project?: Project }[];
  selected: Set<string>;
  onChange: (s: Set<string>) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground mr-1 w-20 text-xs">{label}</span>
      {options.map((o) => {
        const active = selected.has(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => {
              const next = new Set(selected);
              if (active) next.delete(o.value);
              else next.add(o.value);
              onChange(next);
            }}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs transition-colors",
              active
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground hover:text-foreground hover:border-foreground/30",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function OwnerSection({
  group,
  isMe,
  currentUserId,
  projectsById,
}: {
  group: OwnerGroup;
  isMe: boolean;
  currentUserId: string;
  projectsById: Map<string, Project>;
}) {
  const pct = group.total ? Math.round((100 * group.done) / group.total) : 0;
  const name = displayName(group.profile);

  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      aria-label={name}
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <span className="bg-secondary grid size-9 place-items-center rounded-full text-xs font-semibold">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-medium">
            {name}
            {isMe && <span className="text-muted-foreground text-xs font-normal">(you)</span>}
          </div>
          <div className="text-muted-foreground text-xs">{group.profile.department ?? "No department"}</div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span
            className={cn(
              "rounded-md px-2 py-0.5 text-xs font-medium tabular-nums ring-1 ring-inset",
              pct === 100 && group.total > 0
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-secondary ring-border",
            )}
            title={`${group.done} of ${group.total} tasks done`}
          >
            {group.done}/{group.total} · {pct}%
          </span>
          {group.privateCount > 0 && (
            <span
              className="text-muted-foreground inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs ring-1 ring-border ring-inset"
              title={`${group.privateCount} private task${group.privateCount === 1 ? "" : "s"}`}
            >
              <Lock className="size-3" /> {group.privateCount}
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {group.objectives.map((o) => (
          <ObjectiveCard
            key={o.id}
            objective={o}
            project={o.project_id ? projectsById.get(o.project_id) : undefined}
            currentUserId={currentUserId}
          />
        ))}
      </div>
    </motion.section>
  );
}

function ObjectiveCard({
  objective,
  project,
  currentUserId,
}: {
  objective: ObjectiveWithTasks;
  project?: Project;
  currentUserId: string;
}) {
  return (
    <motion.article layout transition={{ duration: 0.2, ease: "easeOut" }} className="bg-card rounded-xl border p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm leading-snug font-medium">{objective.title}</h3>
        <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{objective.progress}%</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {project && <ProjectBadge project={project} />}
        <span className="text-muted-foreground text-xs">{objective.period}</span>
        {objective.progress_mode === "manual" && (
          <span className="text-muted-foreground text-xs">· manual</span>
        )}
      </div>
      <ProgressBar value={objective.progress} className="mt-3" />
      {objective.tasks.length > 0 ? (
        <ul className="mt-3 divide-y">
          {objective.tasks.map((t) => (
            <TaskRow key={t.id} task={t} currentUserId={currentUserId} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground mt-3 text-xs">No tasks yet.</p>
      )}
    </motion.article>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  FolderPlus,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import {
  createObjective,
  setObjectiveProgress,
  setObjectiveStatus,
  updateObjective,
} from "@/actions/objectives";
import { createProject, setProjectArchived, updateProject } from "@/actions/projects";
import { createTask } from "@/actions/tasks";
import { ColorDot, EmptyState, ProgressBar, ProjectBadge } from "@/components/shared";
import { TaskRow } from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Slider } from "@/components/ui/slider";
import { useCompanyPulseRealtime } from "@/hooks/use-company-pulse-realtime";
import { DEFAULT_PERIOD, PROJECT_COLORS, type ProjectColor } from "@/lib/constants";
import type { MyWorkspaceData } from "@/lib/data";
import type { Objective, Project } from "@/lib/types/database";
import type { FeedTask } from "@/lib/types/feed";
import { cn } from "@/lib/utils";

type Notify = (message: string) => void;
const ease = { duration: 0.2, ease: "easeOut" } as const;

export function MyObjectives({ data, currentUserId }: { data: MyWorkspaceData; currentUserId: string }) {
  useCompanyPulseRealtime({ channelName: "my-objectives" });

  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const notify = useCallback<Notify>((m) => setError(m), []);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  const tasksByObjective = useMemo(() => {
    const map = new Map<string, FeedTask[]>();
    for (const t of data.tasks) {
      const list = map.get(t.objective_id) ?? [];
      list.push(t);
      map.set(t.objective_id, list);
    }
    return map;
  }, [data.tasks]);

  const projectsById = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  const activeProjects = data.projects.filter((p) => p.status === "active");

  const visible = data.objectives.filter((o) => (showArchived ? true : o.status !== "archived"));
  const archivedCount = data.objectives.filter((o) => o.status === "archived").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My objectives</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Everyone can see your objectives and task status. Lock a task to keep its title private.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section className="space-y-4" aria-label="Objectives">
          <NewObjectiveForm projects={activeProjects} notify={notify} />

          {visible.length === 0 ? (
            <EmptyState title="No objectives yet">Add your first one above.</EmptyState>
          ) : (
            <LayoutGroup>
              <motion.div layout className="space-y-4">
                <AnimatePresence initial={false}>
                  {visible.map((o) => (
                    <EditableObjectiveCard
                      key={o.id}
                      objective={o}
                      project={o.project_id ? projectsById.get(o.project_id) : undefined}
                      projects={activeProjects}
                      tasks={tasksByObjective.get(o.id) ?? []}
                      currentUserId={currentUserId}
                      notify={notify}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            </LayoutGroup>
          )}

          {archivedCount > 0 && (
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground text-xs"
              onClick={() => setShowArchived((s) => !s)}
            >
              {showArchived ? "Hide" : "Show"} {archivedCount} archived objective{archivedCount === 1 ? "" : "s"}
            </button>
          )}
        </section>

        <ProjectsPanel projects={data.projects} objectives={data.objectives} notify={notify} />
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={ease}
            className="bg-foreground text-background fixed right-4 bottom-4 z-50 flex max-w-sm items-start gap-3 rounded-lg px-4 py-3 text-sm shadow-lg"
          >
            <span className="flex-1">{error}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setError(null)}>
              <X className="size-4 opacity-70" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// -----------------------------------------------------------------------------
// New objective
// -----------------------------------------------------------------------------

function NewObjectiveForm({ projects, notify }: { projects: Project[]; notify: Notify }) {
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [projectId, setProjectId] = useState("");

  return (
    <form
      className="bg-card flex flex-wrap items-center gap-2 rounded-xl border p-3 shadow-xs"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        startTransition(async () => {
          const res = await createObjective({ title, period, projectId: projectId || null });
          if (res.ok) setTitle("");
          else notify(res.error);
        });
      }}
    >
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="New objective, e.g. Cut onboarding time to 2 weeks"
        maxLength={200}
        className="min-w-[14rem] flex-1"
        aria-label="Objective title"
      />
      <Input
        value={period}
        onChange={(e) => setPeriod(e.target.value)}
        className="w-28"
        maxLength={40}
        aria-label="Period"
      />
      <NativeSelect
        value={projectId}
        onChange={(e) => setProjectId(e.target.value)}
        aria-label="Project"
        className="h-9"
      >
        <option value="">No project</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </NativeSelect>
      <Button type="submit" disabled={pending || !title.trim()}>
        {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        Add objective
      </Button>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Objective card
// -----------------------------------------------------------------------------

function EditableObjectiveCard({
  objective,
  project,
  projects,
  tasks,
  currentUserId,
  notify,
}: {
  objective: Objective;
  project?: Project;
  projects: Project[];
  tasks: FeedTask[];
  currentUserId: string;
  notify: Notify;
}) {
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const archived = objective.status === "archived";
  const completed = objective.status === "completed";

  function act(fn: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) notify(res.error ?? "Something went wrong.");
    });
  }

  // Keep an archived project selectable if it's still the linked one.
  const projectChoices =
    project && project.status === "archived" ? [...projects, project] : projects;

  return (
    <motion.article
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={ease}
      className={cn("bg-card rounded-xl border p-4 shadow-xs", archived && "opacity-70")}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start gap-2">
        {editing ? (
          <ObjectiveEditForm
            objective={objective}
            onDone={() => setEditing(false)}
            onSave={(patch) => {
              setEditing(false);
              act(() => updateObjective({ id: objective.id, ...patch }));
            }}
          />
        ) : (
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className={cn("font-medium", completed && "text-muted-foreground line-through")}>
                {objective.title}
              </h3>
              {pending && <Loader2 className="text-muted-foreground size-3.5 animate-spin" />}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {project && <ProjectBadge project={project} />}
              <span className="text-muted-foreground text-xs">{objective.period}</span>
              {completed && <span className="text-xs text-emerald-700">· Completed</span>}
              {archived && <span className="text-muted-foreground text-xs">· Archived</span>}
            </div>
          </div>
        )}

        {!editing && (
          <div className="flex items-center gap-1">
            <NativeSelect
              aria-label="Link to project"
              value={objective.project_id ?? ""}
              onChange={(e) =>
                act(() => updateObjective({ id: objective.id, projectId: e.target.value || null }))
              }
            >
              <option value="">Standalone</option>
              {projectChoices.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.status === "archived" ? " (archived)" : ""}
                </option>
              ))}
            </NativeSelect>
            <Button variant="ghost" size="icon-sm" aria-label="Edit objective" title="Edit" onClick={() => setEditing(true)}>
              <Pencil />
            </Button>
            {!archived && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={completed ? "Reopen objective" : "Mark objective complete"}
                title={completed ? "Reopen" : "Mark complete"}
                onClick={() => act(() => setObjectiveStatus(objective.id, completed ? "active" : "completed"))}
              >
                {completed ? <RotateCcw /> : <CheckCircle2 />}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={archived ? "Restore objective" : "Archive objective"}
              title={archived ? "Restore" : "Archive"}
              onClick={() => act(() => setObjectiveStatus(objective.id, archived ? "active" : "archived"))}
            >
              {archived ? <ArchiveRestore /> : <Archive />}
            </Button>
          </div>
        )}
      </div>

      {/* Progress */}
      <ProgressControl objective={objective} taskCount={tasks.length} notify={notify} disabled={archived} />

      {/* Tasks */}
      <ul className="mt-3 space-y-0.5">
        <AnimatePresence initial={false}>
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} currentUserId={currentUserId} editable={!archived} onError={notify} />
          ))}
        </AnimatePresence>
      </ul>

      {!archived && <AddTaskInput objectiveId={objective.id} notify={notify} />}
    </motion.article>
  );
}

function ObjectiveEditForm({
  objective,
  onSave,
  onDone,
}: {
  objective: Objective;
  onSave: (patch: { title: string; period: string }) => void;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(objective.title);
  const [period, setPeriod] = useState(objective.period);
  return (
    <form
      className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || !period.trim()) return;
        onSave({ title, period });
      }}
    >
      <Input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={200}
        className="min-w-[12rem] flex-1"
        aria-label="Objective title"
        onKeyDown={(e) => e.key === "Escape" && onDone()}
      />
      <Input value={period} onChange={(e) => setPeriod(e.target.value)} maxLength={40} className="w-28" aria-label="Period" />
      <Button type="submit" size="sm">
        Save
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={onDone}>
        Cancel
      </Button>
    </form>
  );
}

function ProgressControl({
  objective,
  taskCount,
  notify,
  disabled,
}: {
  objective: Objective;
  taskCount: number;
  notify: Notify;
  disabled?: boolean;
}) {
  const [, startTransition] = useTransition();
  const [mode, setMode] = useState(objective.progress_mode);
  const [value, setValue] = useState(objective.progress);

  // Follow the server (auto progress changes as tasks are completed).
  useEffect(() => setMode(objective.progress_mode), [objective.progress_mode]);
  useEffect(() => setValue(objective.progress), [objective.progress]);

  function save(nextMode: "auto" | "manual", progress?: number) {
    startTransition(async () => {
      const res = await setObjectiveProgress({ id: objective.id, mode: nextMode, progress });
      if (!res.ok) {
        notify(res.error);
        setMode(objective.progress_mode);
        setValue(objective.progress);
      }
    });
  }

  const isAuto = mode === "auto";

  return (
    <div className="mt-4 rounded-lg border px-3 py-2.5">
      <div className="mb-2.5 flex items-center gap-3">
        <div role="radiogroup" aria-label="Progress mode" className="bg-muted inline-flex rounded-md p-0.5 text-xs">
          {(["auto", "manual"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              disabled={disabled}
              onClick={() => {
                if (m === mode) return;
                setMode(m);
                save(m, m === "manual" ? value : undefined);
              }}
              className={cn(
                "relative rounded px-2.5 py-1 capitalize transition-colors disabled:opacity-50",
                mode === m ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {mode === m && (
                <motion.span
                  layoutId={`mode-pill-${objective.id}`}
                  className="bg-background absolute inset-0 rounded shadow-xs"
                  transition={ease}
                />
              )}
              <span className="relative">{m}</span>
            </button>
          ))}
        </div>
        <span className="text-muted-foreground text-xs">
          {isAuto
            ? taskCount
              ? "Based on done tasks"
              : "Add tasks to track progress"
            : "Set by you"}
        </span>
        <span className="ml-auto text-sm font-medium tabular-nums">{value}%</span>
      </div>
      {isAuto ? (
        <ProgressBar value={value} />
      ) : (
        <Slider
          value={[value]}
          min={0}
          max={100}
          step={5}
          disabled={disabled}
          aria-label="Manual progress"
          onValueChange={([v]) => setValue(v)}
          onValueCommit={([v]) => save("manual", v)}
        />
      )}
    </div>
  );
}

function AddTaskInput({ objectiveId, notify }: { objectiveId: string; notify: Notify }) {
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function submit() {
    const value = title.trim();
    if (!value || pending) return;
    startTransition(async () => {
      const res = await createTask({ objectiveId, title: value, isPrivate });
      if (res.ok) {
        setTitle("");
        inputRef.current?.focus();
      } else {
        notify(res.error);
      }
    });
  }

  return (
    <div className="mt-2 flex items-center gap-1.5 pl-1.5">
      <Plus className="text-muted-foreground size-4 shrink-0" />
      <input
        ref={inputRef}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        maxLength={200}
        placeholder="Add task"
        aria-label="Add task"
        className="placeholder:text-muted-foreground h-8 min-w-0 flex-1 bg-transparent text-sm outline-none"
      />
      {pending && <Loader2 className="text-muted-foreground size-3.5 animate-spin" />}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-pressed={isPrivate}
        onClick={() => setIsPrivate((p) => !p)}
        className={cn("text-muted-foreground", isPrivate && "text-foreground bg-muted")}
        title={isPrivate ? "New task will be private" : "New task will be visible to colleagues"}
      >
        {isPrivate ? <Lock /> : <LockOpen />}
        {isPrivate ? "Private" : "Public"}
      </Button>
      {title.trim() && (
        <Button type="button" size="xs" onClick={submit} disabled={pending}>
          Add
        </Button>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Projects
// -----------------------------------------------------------------------------

function ProjectsPanel({
  projects,
  objectives,
  notify,
}: {
  projects: Project[];
  objectives: Objective[];
  notify: Notify;
}) {
  const [showArchived, setShowArchived] = useState(false);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of objectives) {
      if (o.project_id && o.status !== "archived") m.set(o.project_id, (m.get(o.project_id) ?? 0) + 1);
    }
    return m;
  }, [objectives]);

  const active = projects.filter((p) => p.status === "active");
  const archived = projects.filter((p) => p.status === "archived");

  return (
    <aside className="space-y-3" aria-label="Projects">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Projects</h2>
        <span className="text-muted-foreground text-xs">{active.length}</span>
      </div>
      <NewProjectForm notify={notify} />
      <ul className="space-y-1">
        <AnimatePresence initial={false}>
          {active.map((p) => (
            <ProjectItem key={p.id} project={p} count={counts.get(p.id) ?? 0} notify={notify} />
          ))}
        </AnimatePresence>
      </ul>
      {active.length === 0 && (
        <p className="text-muted-foreground text-xs">
          Projects are optional. Group related objectives under a name and colour.
        </p>
      )}
      {archived.length > 0 && (
        <div>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground text-xs"
            onClick={() => setShowArchived((s) => !s)}
          >
            {showArchived ? "Hide" : "Show"} {archived.length} archived
          </button>
          {showArchived && (
            <ul className="mt-1 space-y-1">
              {archived.map((p) => (
                <ProjectItem key={p.id} project={p} count={counts.get(p.id) ?? 0} notify={notify} />
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: ProjectColor) => void }) {
  return (
    <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-1.5">
      {PROJECT_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={cn(
            "grid size-5 place-items-center rounded-full ring-offset-2 transition-shadow",
            value === c && "ring-foreground/60 ring-2",
          )}
        >
          <ColorDot color={c} className="size-3.5" />
        </button>
      ))}
    </div>
  );
}

function NewProjectForm({ notify }: { notify: Notify }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<ProjectColor>("blue");
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button variant="outline" size="sm" className="w-full justify-start" onClick={() => setOpen(true)}>
        <FolderPlus /> New project
      </Button>
    );
  }

  return (
    <form
      className="bg-card space-y-2.5 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        startTransition(async () => {
          const res = await createProject({ name, color });
          if (res.ok) {
            setName("");
            setOpen(false);
          } else notify(res.error);
        });
      }}
    >
      <Input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Project name"
        maxLength={80}
        aria-label="Project name"
        className="h-8"
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      />
      <ColorPicker value={color} onChange={setColor} />
      <div className="flex gap-2">
        <Button type="submit" size="xs" disabled={pending || !name.trim()}>
          {pending && <Loader2 className="animate-spin" />}
          Create
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ProjectItem({ project, count, notify }: { project: Project; count: number; notify: Notify }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);
  const [color, setColor] = useState<ProjectColor>(project.color as ProjectColor);
  const [pending, startTransition] = useTransition();
  const archived = project.status === "archived";

  useEffect(() => {
    setName(project.name);
    setColor(project.color as ProjectColor);
  }, [project.name, project.color]);

  function act(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) after?.();
      else notify(res.error ?? "Something went wrong.");
    });
  }

  if (editing) {
    return (
      <li className="bg-card space-y-2.5 rounded-lg border p-3">
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          className="h-8"
          aria-label="Project name"
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
            if (e.key === "Enter" && name.trim())
              act(() => updateProject({ id: project.id, name, color }), () => setEditing(false));
          }}
        />
        <ColorPicker value={color} onChange={setColor} />
        <div className="flex gap-2">
          <Button
            size="xs"
            disabled={pending || !name.trim()}
            onClick={() => act(() => updateProject({ id: project.id, name, color }), () => setEditing(false))}
          >
            Save
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      </li>
    );
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={ease}
      className={cn("group hover:bg-muted/60 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm", archived && "opacity-60")}
    >
      <ColorDot color={project.color} />
      <span className="min-w-0 flex-1 truncate">{project.name}</span>
      <span className="text-muted-foreground text-xs tabular-nums group-hover:hidden">{count}</span>
      <span className="hidden items-center group-focus-within:flex group-hover:flex">
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${project.name}`} onClick={() => setEditing(true)}>
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={archived ? `Restore ${project.name}` : `Archive ${project.name}`}
          title={archived ? "Restore" : "Archive (objectives stay linked)"}
          onClick={() => act(() => setProjectArchived(project.id, !archived))}
        >
          {archived ? <ArchiveRestore /> : <Archive />}
        </Button>
      </span>
    </motion.li>
  );
}

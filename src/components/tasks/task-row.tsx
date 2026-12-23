"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  CalendarDays,
  Check,
  Circle,
  CircleDot,
  Lock,
  LockOpen,
  NotebookPen,
  OctagonAlert,
  Trash2,
} from "lucide-react";
import {
  deleteTask,
  setTaskPrivacy,
  updateTaskDetails,
  updateTaskDueDate,
  updateTaskStatus,
} from "@/actions/tasks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { TASK_STATUSES, TASK_STATUS_LABEL } from "@/lib/constants";
import type { TaskStatus } from "@/lib/types/database";
import type { FeedTask } from "@/lib/types/feed";
import { cn } from "@/lib/utils";

const STATUS_ICON: Record<TaskStatus, React.ReactNode> = {
  todo: <Circle className="text-muted-foreground size-4" />,
  in_progress: <CircleDot className="size-4 text-blue-600" />,
  blocked: <OctagonAlert className="size-4 text-rose-600" />,
  done: <Check className="size-4 text-emerald-600" />,
};

function formatDue(due: string | null) {
  if (!due) return null;
  const d = new Date(`${due}T00:00:00`);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function isOverdue(due: string | null, status: TaskStatus) {
  if (!due || status === "done") return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(`${due}T00:00:00`) < today;
}

const rowTransition = { duration: 0.2, ease: "easeOut" } as const;

export function TaskRow({
  task,
  currentUserId,
  editable = false,
  onError,
}: {
  task: FeedTask;
  currentUserId: string;
  /** Show inline editing controls (only honoured for the owner). */
  editable?: boolean;
  onError?: (message: string) => void;
}) {
  const isOwner = task.owner_id === currentUserId;
  // RLS returns title = null to non-owners for private tasks.
  const isConfidential = !isOwner && task.is_private && task.title === null;

  if (isConfidential) return <ConfidentialRow task={task} />;
  if (isOwner && editable) return <EditableTaskRow task={task} onError={onError} />;

  return (
    <motion.li layout="position" transition={rowTransition} className="flex items-center gap-2.5 py-1.5 text-sm">
      {STATUS_ICON[task.status]}
      <span className={cn("min-w-0 flex-1 truncate", task.status === "done" && "text-muted-foreground line-through")}>
        {task.title ?? "Untitled task"}
      </span>
      {task.is_private && isOwner && <PrivateBadge />}
      <DueLabel due={task.due_date} status={task.status} />
    </motion.li>
  );
}

// -----------------------------------------------------------------------------

function ConfidentialRow({ task }: { task: FeedTask }) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={rowTransition}
      className="py-1"
    >
      <div
        className="border-muted-foreground/30 bg-muted/40 text-muted-foreground relative flex items-center gap-2.5 overflow-hidden rounded-md border border-dashed px-2.5 py-1.5 text-xs"
        aria-label="Confidential task"
      >
        {!reduce && (
          <motion.span
            aria-hidden
            className="via-background/70 pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent to-transparent"
            initial={{ x: "-120%" }}
            animate={{ x: "320%" }}
            transition={{ duration: 2.6, ease: "linear", repeat: Infinity, repeatDelay: 1.8 }}
          />
        )}
        <Lock className="size-3.5 shrink-0" />
        <span className="flex-1 italic">Confidential work in progress</span>
        <span className="flex items-center gap-1.5">
          {STATUS_ICON[task.status]}
          <span className="hidden sm:inline">{TASK_STATUS_LABEL[task.status]}</span>
        </span>
        <DueLabel due={task.due_date} status={task.status} />
      </div>
    </motion.li>
  );
}

function PrivateBadge() {
  return (
    <Badge variant="outline" className="text-muted-foreground gap-1 font-normal">
      <Lock /> Private
    </Badge>
  );
}

function DueLabel({ due, status }: { due: string | null; status: TaskStatus }) {
  const label = formatDue(due);
  if (!label) return null;
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1 text-xs tabular-nums",
        isOverdue(due, status) ? "text-rose-600" : "text-muted-foreground",
      )}
    >
      <CalendarDays className="size-3" />
      {label}
    </span>
  );
}

// -----------------------------------------------------------------------------

type Optimistic = Partial<Pick<FeedTask, "status" | "is_private" | "due_date" | "title" | "notes">>;

function EditableTaskRow({ task, onError }: { task: FeedTask; onError?: (m: string) => void }) {
  const [pending, startTransition] = useTransition();
  const [view, patch] = useOptimistic<FeedTask, Optimistic>(task, (cur, p) => ({ ...cur, ...p }));
  const [editingTitle, setEditingTitle] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState(task.notes ?? "");
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => setNotesDraft(task.notes ?? ""), [task.notes]);
  useEffect(() => {
    if (editingTitle) titleRef.current?.select();
  }, [editingTitle]);

  function run(optimistic: Optimistic, action: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      patch(optimistic);
      const res = await action();
      if (!res.ok) onError?.(res.error ?? "Something went wrong.");
    });
  }

  function saveTitle(value: string) {
    setEditingTitle(false);
    const next = value.trim();
    if (!next || next === task.title) return;
    run({ title: next }, () => updateTaskDetails({ id: task.id, title: next }));
  }

  function togglePrivacy() {
    const makePrivate = !view.is_private;
    let clearNotes = false;
    if (makePrivate && task.notes) {
      clearNotes = window.confirm(
        "Also clear this task's notes?\n\nOK clears them. Cancel keeps them, visible only to you.",
      );
    }
    run({ is_private: makePrivate, ...(clearNotes ? { notes: null } : {}) }, () =>
      setTaskPrivacy({ id: task.id, isPrivate: makePrivate, clearNotes }),
    );
  }

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={rowTransition}
      className={cn("group rounded-md transition-opacity", pending && "opacity-70")}
    >
      <div className="hover:bg-muted/50 flex flex-wrap items-center gap-2 rounded-md px-1.5 py-1 text-sm">
        <button
          type="button"
          aria-label={view.status === "done" ? "Mark as to do" : "Mark as done"}
          className="hover:bg-muted grid size-6 place-items-center rounded"
          onClick={() => {
            const status: TaskStatus = view.status === "done" ? "todo" : "done";
            run({ status }, () => updateTaskStatus({ id: task.id, status }));
          }}
        >
          {STATUS_ICON[view.status]}
        </button>

        <div className="min-w-[8rem] flex-1">
          {editingTitle ? (
            <input
              ref={titleRef}
              defaultValue={view.title ?? ""}
              maxLength={200}
              aria-label="Task title"
              className="focus-visible:ring-ring/50 w-full rounded border bg-transparent px-1.5 py-0.5 text-sm outline-none focus-visible:ring-2"
              onBlur={(e) => saveTitle(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setEditingTitle(false);
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className={cn(
                "w-full truncate rounded px-1.5 py-0.5 text-left hover:underline hover:decoration-dotted",
                view.status === "done" && "text-muted-foreground line-through",
              )}
              title="Click to rename"
            >
              {view.title ?? "Untitled task"}
            </button>
          )}
        </div>

        {view.is_private && <PrivateBadge />}

        <NativeSelect
          aria-label="Status"
          value={view.status}
          onChange={(e) => {
            const status = e.target.value as TaskStatus;
            run({ status }, () => updateTaskStatus({ id: task.id, status }));
          }}
        >
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {TASK_STATUS_LABEL[s]}
            </option>
          ))}
        </NativeSelect>

        <input
          type="date"
          aria-label="Due date"
          value={view.due_date ?? ""}
          onChange={(e) => {
            const dueDate = e.target.value || null;
            run({ due_date: dueDate }, () => updateTaskDueDate({ id: task.id, dueDate }));
          }}
          className={cn(
            "border-input h-8 rounded-md border bg-transparent px-2 text-xs shadow-xs outline-none",
            isOverdue(view.due_date, view.status) && "text-rose-600",
          )}
        />

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-pressed={view.is_private}
          aria-label={view.is_private ? "Make task visible to colleagues" : "Make task private"}
          title={view.is_private ? "Private: only you see the title" : "Visible to colleagues"}
          onClick={togglePrivacy}
        >
          {view.is_private ? <Lock /> : <LockOpen className="text-muted-foreground" />}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-expanded={showNotes}
          aria-label="Notes"
          title="Notes"
          onClick={() => setShowNotes((s) => !s)}
        >
          <NotebookPen className={cn(!view.notes && "text-muted-foreground")} />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Delete task"
          title="Delete task"
          className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => {
            if (window.confirm("Delete this task?")) {
              startTransition(async () => {
                const res = await deleteTask({ id: task.id });
                if (!res.ok) onError?.(res.error);
              });
            }
          }}
        >
          <Trash2 />
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {showNotes && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={rowTransition}
            className="overflow-hidden"
          >
            <div className="py-1.5 pr-1.5 pl-9">
              <Textarea
                value={notesDraft}
                maxLength={5000}
                placeholder={view.is_private ? "Private notes (only you can see these)" : "Notes (visible to colleagues)"}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={() => {
                  const next = notesDraft.trim();
                  if (next === (task.notes ?? "")) return;
                  run({ notes: next || null }, () => updateTaskDetails({ id: task.id, notes: next || null }));
                }}
                className="text-xs"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

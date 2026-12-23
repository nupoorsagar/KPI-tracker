"use client";

import { motion } from "motion/react";
import { projectColor } from "@/lib/constants";
import type { Project } from "@/lib/types/database";
import { cn } from "@/lib/utils";

export function ProjectBadge({
  project,
  className,
}: {
  project: Pick<Project, "name" | "color" | "status">;
  className?: string;
}) {
  const c = projectColor(project.color);
  return (
    <span
      className={cn(
        "inline-flex max-w-[12rem] items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        c.badge,
        project.status === "archived" && "opacity-60",
        className,
      )}
      title={project.status === "archived" ? `${project.name} (archived)` : project.name}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", c.dot)} />
      <span className="truncate">{project.name}</span>
    </span>
  );
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn("inline-block size-2.5 rounded-full", projectColor(color).dot, className)} />;
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn("bg-muted h-1.5 w-full overflow-hidden rounded-full", className)}
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className={cn("h-full rounded-full", v === 100 ? "bg-emerald-500" : "bg-primary")}
        initial={false}
        animate={{ width: `${v}%` }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="text-muted-foreground rounded-xl border border-dashed px-6 py-12 text-center text-sm">
      <p className="text-foreground font-medium">{title}</p>
      {children && <div className="mt-1">{children}</div>}
    </div>
  );
}

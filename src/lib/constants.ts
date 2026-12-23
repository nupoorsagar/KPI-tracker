// Must match public.allowed_email_domains. The database trigger is the real
// gate; this list only gives fast feedback in the signup form.
export const ALLOWED_EMAIL_DOMAINS = ["ultralinkit.com", "smartwaypharma.co.uk"] as const;

export function isAllowedEmail(email: string) {
  const domain = email.trim().toLowerCase().split("@")[1];
  return !!domain && (ALLOWED_EMAIL_DOMAINS as readonly string[]).includes(domain);
}

export const DEFAULT_PERIOD = "Q1 2027";

export const PROJECT_COLORS = [
  "slate",
  "blue",
  "emerald",
  "amber",
  "rose",
  "violet",
  "cyan",
  "orange",
] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];

// Literal class strings so Tailwind picks them up.
export const PROJECT_COLOR_CLASSES: Record<ProjectColor, { dot: string; badge: string }> = {
  slate: { dot: "bg-slate-500", badge: "bg-slate-100 text-slate-700 ring-slate-200" },
  blue: { dot: "bg-blue-500", badge: "bg-blue-50 text-blue-700 ring-blue-200" },
  emerald: { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  amber: { dot: "bg-amber-500", badge: "bg-amber-50 text-amber-800 ring-amber-200" },
  rose: { dot: "bg-rose-500", badge: "bg-rose-50 text-rose-700 ring-rose-200" },
  violet: { dot: "bg-violet-500", badge: "bg-violet-50 text-violet-700 ring-violet-200" },
  cyan: { dot: "bg-cyan-500", badge: "bg-cyan-50 text-cyan-800 ring-cyan-200" },
  orange: { dot: "bg-orange-500", badge: "bg-orange-50 text-orange-800 ring-orange-200" },
};

export function projectColor(color: string | null | undefined) {
  return PROJECT_COLOR_CLASSES[(color as ProjectColor) ?? "slate"] ?? PROJECT_COLOR_CLASSES.slate;
}

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done"] as const;

export const TASK_STATUS_LABEL: Record<(typeof TASK_STATUSES)[number], string> = {
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
};

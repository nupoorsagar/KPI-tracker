import { z } from "zod";
import { PROJECT_COLORS, TASK_STATUSES, isAllowedEmail } from "./constants";

const uuid = z.string().uuid();
const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .nullable();

// ---------- auth ----------
export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export const signUpSchema = z.object({
  fullName: trimmed(1, 120, "Full name"),
  department: z.string().trim().max(80).optional().default(""),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email")
    .refine(isAllowedEmail, "Use your @ultralinkit.com or @smartwaypharma.co.uk email"),
  password: z.string().min(8, "Use at least 8 characters"),
});

// ---------- projects ----------
export const projectCreateSchema = z.object({
  name: trimmed(1, 80, "Name"),
  color: z.enum(PROJECT_COLORS).default("slate"),
  description: z.string().trim().max(500).nullish(),
});

export const projectUpdateSchema = z.object({
  id: uuid,
  name: trimmed(1, 80, "Name").optional(),
  color: z.enum(PROJECT_COLORS).optional(),
  description: z.string().trim().max(500).nullish(),
  status: z.enum(["active", "archived"]).optional(),
});

// ---------- objectives ----------
export const objectiveCreateSchema = z.object({
  title: trimmed(1, 200, "Title"),
  period: trimmed(1, 40, "Period").optional(),
  projectId: uuid.nullable().optional(),
});

export const objectiveUpdateSchema = z.object({
  id: uuid,
  title: trimmed(1, 200, "Title").optional(),
  period: trimmed(1, 40, "Period").optional(),
  projectId: uuid.nullable().optional(),
  status: z.enum(["active", "completed", "archived"]).optional(),
});

export const objectiveProgressSchema = z.object({
  id: uuid,
  mode: z.enum(["auto", "manual"]),
  progress: z.number().int().min(0).max(100).optional(),
});

// ---------- tasks ----------
export const taskCreateSchema = z.object({
  objectiveId: uuid,
  title: trimmed(1, 200, "Task title"),
  notes: z.string().trim().max(5000).nullish(),
  dueDate: isoDate.optional(),
  isPrivate: z.boolean().optional().default(false),
});

export const taskStatusSchema = z.object({ id: uuid, status: z.enum(TASK_STATUSES) });
export const taskDueDateSchema = z.object({ id: uuid, dueDate: isoDate });
export const taskPrivacySchema = z.object({
  id: uuid,
  isPrivate: z.boolean(),
  clearNotes: z.boolean().optional().default(false),
});
export const taskDetailsSchema = z.object({
  id: uuid,
  title: trimmed(1, 200, "Task title").optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
});
export const idSchema = z.object({ id: uuid });

export function firstError(error: z.ZodError) {
  return error.issues[0]?.message ?? "Invalid input";
}

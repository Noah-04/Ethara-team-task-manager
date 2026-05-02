import { z } from "zod";

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine((value) => !value || !Number.isNaN(Date.parse(value)), "Invalid date.")
  .transform((value) => (value ? new Date(value) : null));

const optionalAssigneeId = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().trim().min(1, "Assignee is required.").nullable().optional()
);

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters."),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters."),
  role: z.enum(["ADMIN", "MEMBER"]).optional().default("MEMBER")
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1, "Password is required.")
});

export const projectCreateSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters."),
  description: optionalText,
  dueDate: optionalDate
});

export const projectUpdateSchema = projectCreateSchema.partial();

export const memberCreateSchema = z.object({
  userId: z.string().min(1, "User is required."),
  role: z.enum(["ADMIN", "MEMBER"]).default("MEMBER")
});

export const memberUpdateSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"])
});

export const taskCreateSchema = z.object({
  title: z.string().trim().min(2, "Task title must be at least 2 characters."),
  description: optionalText,
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional().default("TODO"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional().default("MEDIUM"),
  dueDate: optionalDate,
  assigneeId: optionalAssigneeId.transform((value) => value ?? null)
});

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(2).optional(),
  description: optionalText.nullable(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  dueDate: optionalDate.optional(),
  assigneeId: optionalAssigneeId
});

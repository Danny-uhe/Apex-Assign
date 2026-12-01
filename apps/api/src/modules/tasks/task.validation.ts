import { z } from "zod";

export const createTaskSchema = z.object({
  title: z.string().trim().min(3, "Task title is required").max(200),
  description: z.string().trim().max(5000).optional(),

  status: z
    .enum(["todo", "in_progress", "in_review", "done"])
    .default("todo"),

  priority: z
    .enum(["low", "medium", "high"])
    .default("medium"),

  dueDate: z.string()
    .transform((v) => {
      // Accept "YYYY-MM-DD" from date inputs — convert to ISO
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v).toISOString();
      return v;
    })
    .pipe(z.string().datetime())
    .optional(),

  points: z.number().int().min(0).max(1000).default(0),

  assignedToId: z.string().max(64).optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  title: z.string().trim().min(3, "Task title is required").max(200).optional(),

  description: z.string().trim().max(5000).optional(),

  status: z
    .enum(["todo", "in_progress", "in_review", "done"])
    .optional(),

  priority: z
    .enum(["low", "medium", "high"])
    .optional(),

  dueDate: z.string()
    .transform((v) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v).toISOString();
      return v;
    })
    .pipe(z.string().datetime())
    .nullable()
    .optional(),

  points: z.number().int().min(0).max(1000).optional(),

  assignedToId: z.string().max(64).nullable().optional(),
});

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const taskReviewSchema = z.object({
  decision: z.enum(["approved", "changes_requested"]),
  feedback: z.string().trim().max(2000).optional(),
}).superRefine((review, context) => {
  if (review.decision === "changes_requested" && !review.feedback) {
    context.addIssue({
      code: "custom",
      path: ["feedback"],
      message: "Feedback is required when requesting changes",
    });
  }
});

export type TaskReviewInput = z.infer<typeof taskReviewSchema>;
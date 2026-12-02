import { Queue } from "bullmq";
import {
  redisConnection,
  isRedisReady,
  hasRedisAuthFailed,
  isRedisAuthError,
  markRedisAuthFailed,
} from "../config/redis.js";
import {
  sendEmailDirectly,
  type EmailJobData,
  type EmailJobName,
} from "./email.sender.js";

export type { EmailJobData, EmailJobName };

// ── Queue instance ─────────────────────────────────────────────────────────

export const emailQueue = new Queue<EmailJobData>("email", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: { count: 100 },
    removeOnFail:     { count: 500 },
  },
});

emailQueue.on("error", (err) => {
  if (isRedisAuthError(err)) {
    markRedisAuthFailed(err);
    return;
  }
  // Suppress repetitive connection noise — redis.ts already logs it
  if (
    !hasRedisAuthFailed() &&
    !err.message.includes("ETIMEDOUT") &&
    !err.message.includes("ECONNREFUSED")
  ) {
    console.error("[EmailQueue] Queue error:", err.message);
  }
});

// ── Helpers — queue via Redis or fall back directly to SMTP ─────────────────

async function deliverDirectEmail(
  name: EmailJobName,
  data: EmailJobData,
  throwOnDirectFailure: boolean
) {
  try {
    await sendEmailDirectly(data);
  } catch (smtpErr) {
    console.error(
      `[EmailQueue] Direct SMTP delivery failed for "${name}" (${data.to}):`,
      (smtpErr as Error).message
    );
    if (throwOnDirectFailure) {
      throw smtpErr;
    }
  }
}

export async function dispatchEmail(
  name: EmailJobName,
  data: EmailJobData,
  options: { throwOnDirectFailure?: boolean } = {}
) {
  const { throwOnDirectFailure = false } = options;

  if (!isRedisReady()) {
    console.warn(`[EmailQueue] Redis unavailable — sending "${name}" directly via SMTP for:`, data.to);
    await deliverDirectEmail(name, data, throwOnDirectFailure);
    return;
  }

  try {
    await emailQueue.add(name, data);
  } catch (err) {
    const error = err as Error;
    if (isRedisAuthError(error)) {
      markRedisAuthFailed(error);
    } else {
      console.warn(`[EmailQueue] Queue add failed for "${name}" (${error.message}) — falling back to direct SMTP for:`, data.to);
    }
    await deliverDirectEmail(name, data, throwOnDirectFailure);
  }
}

export async function queueInviteEmail(data: {
  to: string;
  inviteeName: string;
  inviterName: string;
  orgName: string;
  role: "admin" | "member";
  token: string;
}) {
  await dispatchEmail(
    "send-invite",
    { type: "send-invite", ...data },
    { throwOnDirectFailure: true }
  );
}

export async function queuePasswordResetEmail(data: {
  to: string;
  userName: string;
  token: string;
}) {
  await dispatchEmail(
    "send-password-reset",
    { type: "send-password-reset", ...data },
    { throwOnDirectFailure: true }
  );
}

export async function queueWelcomeEmail(data: {
  to: string;
  userName: string;
  orgName: string;
}) {
  await dispatchEmail("send-welcome", { type: "send-welcome", ...data });
}

export async function queueNewMessageEmail(data: {
  to: string;
  recipientName: string;
  senderName: string;
  projectName: string;
  replyUrl: string;
}) {
  await dispatchEmail("send-new-message", { type: "send-new-message", ...data });
}

export async function queueTaskReminderEmail(data: {
  to: string;
  recipientName: string;
  taskTitle: string;
  dueLabel?: string;
  tasksUrl: string;
}) {
  await dispatchEmail("send-task-reminder", { type: "send-task-reminder", ...data });
}

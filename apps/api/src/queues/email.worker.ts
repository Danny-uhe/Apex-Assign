import { Worker, type Job } from "bullmq";
import {
  redisConnection,
  hasRedisAuthFailed,
  isRedisAuthError,
  markRedisAuthFailed,
} from "../config/redis.js";
import type { EmailJobData } from "./email.sender.js";
import { sendEmailDirectly } from "./email.sender.js";

/**
 * Email worker — processes jobs from the "email" BullMQ queue.
 *
 * Runs in the same process as the API server.
 * BullMQ handles retries automatically on failure (see queue defaultJobOptions).
 */
export function startEmailWorker() {
  const worker = new Worker<EmailJobData>(
    "email",
    async (job: Job<EmailJobData>) => {
      console.log(`[EmailWorker] Processing job "${job.name}" (id: ${job.id})`);
      await sendEmailDirectly(job.data);
    },
    {
      connection: redisConnection,
      concurrency: 5, // process up to 5 emails simultaneously
    }
  );

  // ── Worker event handlers ─────────────────────────────────────────────────
  worker.on("completed", (job) => {
    console.log(`[EmailWorker] Job ${job.id} completed`);
  });

  worker.on("failed", (job, err) => {
    const attempts = job?.attemptsMade ?? 0;
    const max = job?.opts?.attempts ?? 3;
    console.error(
      `[EmailWorker] Job ${job?.id} failed (attempt ${attempts}/${max}): ${err.message}`
    );
  });

  worker.on("error", (err) => {
    if (isRedisAuthError(err)) {
      const alreadyFailed = hasRedisAuthFailed();
      markRedisAuthFailed(err);
      if (!alreadyFailed) {
        console.warn("[EmailWorker] Stopping BullMQ worker because Redis authentication failed");
      }
      void worker.close().catch(() => {});
      return;
    }
    if (!hasRedisAuthFailed()) {
      console.error("[EmailWorker] Worker error:", err.message);
    }
  });

  console.log("[EmailWorker] Started and listening for email jobs");

  return worker;
}

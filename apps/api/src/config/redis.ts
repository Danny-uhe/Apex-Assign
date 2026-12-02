import { Redis } from "ioredis";
import { env } from "./env.js";

let _redis: Redis | null = null;
let _redisReady = false;
let _redisAuthFailed = false;
let _unreadyAttempts = 0;

/** Detect permanent Redis authentication/authorization errors so we don't spin at 200ms. */
export function isRedisAuthError(err: Error): boolean {
  return /WRONGPASS|NOAUTH|user is disabled|invalid username-password/i.test(err.message);
}

/**
 * Mark Redis as unusable due to authentication failure.
 * Stops reconnect loops across both the primary client and BullMQ duplicated clients.
 */
export function markRedisAuthFailed(err: Error) {
  _redisReady = false;
  if (!_redisAuthFailed) {
    _redisAuthFailed = true;
    console.error(
      `[Redis] Authentication failed (${err.message}). Disabling Redis reconnects and using direct email delivery — check REDIS_URL.`
    );
  }
  if (_redis && _redis.status !== "end") {
    setImmediate(() => {
      try {
        _redis?.disconnect(false);
      } catch {
        // ignore disconnect errors
      }
    });
  }
}

function createRedisConnection(): Redis {
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // required by BullMQ
    enableReadyCheck:     false, // required by BullMQ
    family:               4,    // force IPv4 — avoids IPv6 issues on some hosts
    connectTimeout:       10000, // 10s initial connect timeout
    lazyConnect:          true,  // don't connect until first command
    retryStrategy(times: number) {
      if (_redisAuthFailed) {
        return null;
      }
      // Track consecutive retries across TCP connects where AUTH/READY never succeeded,
      // because ioredis resets `times` back to 0 on TCP `"connect"`.
      _unreadyAttempts += 1;
      if (times >= 10 || _unreadyAttempts >= 10) {
        console.warn("[Redis] Giving up after 10 failed attempts — falling back to direct email delivery");
        return null; // stop retrying
      }
      const delay = Math.min(100 * 2 ** Math.max(times, _unreadyAttempts), 5000);
      console.warn(`[Redis] Reconnecting in ${delay}ms (attempt ${_unreadyAttempts})`);
      return delay;
    },
    reconnectOnError(err: Error) {
      if (isRedisAuthError(err)) {
        markRedisAuthFailed(err);
        return false;
      }
      return err.message.includes("READONLY");
    },
  });

  client.on("connect", () => {
    console.log("[Redis] TCP connected");
  });
  client.on("ready", () => {
    _redisReady = true;
    _redisAuthFailed = false;
    _unreadyAttempts = 0;
    console.log("[Redis] Ready");
  });
  client.on("error", (err: Error) => {
    _redisReady = false;
    if (isRedisAuthError(err)) {
      markRedisAuthFailed(err);
      return;
    }
    console.error("[Redis] Error:", err.message);
  });
  client.on("close", () => {
    _redisReady = false;
    if (!_redisAuthFailed) {
      console.warn("[Redis] Connection closed");
    }
  });
  client.on("reconnecting", () => {
    if (!_redisAuthFailed) {
      console.warn("[Redis] Reconnecting…");
    }
  });
  client.on("end", () => {
    _redisReady = false;
    console.warn("[Redis] Connection ended");
  });

  return client;
}

export const redisConnection = (_redis = createRedisConnection());

/** True only when Redis is authenticated and ready. */
export function isRedisReady(): boolean {
  return _redisReady && !_redisAuthFailed;
}

/** True when Redis failed authentication (WRONGPASS / NOAUTH / disabled user). */
export function hasRedisAuthFailed(): boolean {
  return _redisAuthFailed;
}

/**
 * Gracefully close the Redis connection.
 * Safe to call even if Redis never connected.
 */
export async function closeRedis() {
  try {
    if (redisConnection.status !== "end") {
      await redisConnection.quit();
    }
    console.log("[Redis] Connection closed gracefully");
  } catch {
    // Non-fatal — force disconnect
    redisConnection.disconnect();
  }
}

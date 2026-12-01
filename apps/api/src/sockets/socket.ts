import { Server, Socket } from "socket.io";
import { Server as HttpServer } from "node:http";
import jwt from "jsonwebtoken";
import { createAdapter } from "@socket.io/redis-adapter";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { redisConnection, isRedisReady } from "../config/redis.js";
import { setOnline, setOffline, refreshPresence } from "../lib/presence.js";
import { registerMessageHandlers } from "./handlers/message.handler.js";

interface SocketUser {
  userId: string;
  systemRole: "admin" | "member";
}

declare module "socket.io" {
  interface Socket {
    user: SocketUser;
  }
}

let io: Server;

export function getAllowedOrigins(): string[] {
  const extra = env.CORS_ORIGINS
    ? env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  return [
    env.FRONTEND_URL,
    "https://task-management-8fm7.onrender.com",
    ...extra,
    ...(env.NODE_ENV !== "production"
      ? ["http://localhost:5173", "http://localhost:3000"]
      : []),
  ];
}

export function initSocket(httpServer: HttpServer): Server {
  const allowedOrigins = new Set(getAllowedOrigins());

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin)) return callback(null, true);
        callback(new Error(`Socket CORS: origin ${origin} not allowed`));
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
    // Tune for scale
    pingTimeout: 20000,
    pingInterval: 25000,
    transports: ["websocket", "polling"],
  });

  // ── Redis adapter: makes pub/sub work across multiple server instances ──
  let redisAdapterAttached = false;
  const attachRedisAdapter = () => {
    if (redisAdapterAttached || !isRedisReady()) return;

    try {
      // Create a dedicated pub/sub pair so the main connection isn't blocked
      const pubClient = redisConnection.duplicate();
      const subClient = redisConnection.duplicate();
      pubClient.on("error", (err: Error) =>
        console.error("[Socket] Redis publisher error:", err.message)
      );
      subClient.on("error", (err: Error) =>
        console.error("[Socket] Redis subscriber error:", err.message)
      );
      io.adapter(createAdapter(pubClient, subClient));
      redisAdapterAttached = true;
      console.log("[Socket] Redis adapter attached — multi-instance ready");
    } catch (err) {
      console.warn(
        "[Socket] Redis adapter failed — falling back to in-memory:",
        (err as Error).message
      );
    }
  };
  redisConnection.on("ready", attachRedisAdapter);
  attachRedisAdapter();
  if (!redisAdapterAttached) {
    console.warn("[Socket] Redis not ready — using in-memory adapter until it connects");
  }

  // ── JWT auth middleware ─────────────────────────────────────────────────
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error("Unauthorized: no token"));
    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        algorithms: ["HS256"],
      }) as SocketUser;

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        select: { isActive: true, systemRole: true },
      });
      if (!user?.isActive) {
        return next(new Error("Unauthorized: account deactivated"));
      }

      socket.user = {
        userId: decoded.userId,
        systemRole: user.systemRole ?? decoded.systemRole,
      };
      next();
    } catch {
      next(new Error("Unauthorized: invalid token"));
    }
  });

  io.on("connection", (socket: Socket) => {
    handleConnection(socket).catch((err) => {
      console.error("[Socket] Connection handler error:", err?.message ?? err);
      socket.disconnect(true);
    });
  });

  return io;
}

async function handleConnection(socket: Socket) {
  const { userId } = socket.user;

  // Join personal + global rooms immediately (no DB needed)
  socket.join(`user:${userId}`);
  socket.join("global:chat");

  // ── Load project memberships from DB (once per connect) ────────────────
  let memberships: { projectId: string }[] = [];
  try {
    memberships = await prisma.projectMember.findMany({
      where: { userId },
      select: { projectId: true },
    });
    memberships.forEach(({ projectId }) => socket.join(`project:${projectId}`));
  } catch (err) {
    console.warn("[Socket] Could not load project memberships:", (err as Error).message);
  }

  // ── Presence: Redis + live broadcast ───────────────────────────────────
  await setOnline(userId);
  io.to("global:chat").emit("user_presence", { userId, isOnline: true });
  memberships.forEach(({ projectId }) =>
    socket.to(`project:${projectId}`).emit("user_presence", { userId, isOnline: true })
  );

  // Refresh presence TTL on any incoming event (heartbeat)
  socket.onAny(() => {
    refreshPresence(userId).catch(() => {});
  });

  // ── Feature handlers ───────────────────────────────────────────────────
  registerMessageHandlers(io, socket);

  const memberProjectIds = new Set(memberships.map((m) => m.projectId));

  // Typing indicators (verified against project membership)
  socket.on("typing", ({ projectId }: { projectId: string }) => {
    if (!projectId || !memberProjectIds.has(projectId)) return;
    socket.to(`project:${projectId}`).emit("typing", { userId, projectId });
  });
  socket.on("stop_typing", ({ projectId }: { projectId: string }) => {
    if (!projectId || !memberProjectIds.has(projectId)) return;
    socket.to(`project:${projectId}`).emit("stop_typing", { userId, projectId });
  });

  const dmTypingTargets = new Set<string>();
  const forwardDirectTyping = async (
    otherUserId: unknown,
    event: "dm_typing" | "dm_stop_typing"
  ) => {
    if (
      typeof otherUserId !== "string" ||
      !otherUserId ||
      otherUserId === userId
    ) {
      return;
    }

    const [senderMemberships, receiver] = await Promise.all([
      prisma.organizationMember.findMany({
        where: { userId },
        select: { organizationId: true },
      }),
      prisma.user.findUnique({
        where: { id: otherUserId },
        select: {
          isActive: true,
          organizationMembers: { select: { organizationId: true } },
        },
      }),
    ]);

    if (!receiver?.isActive) return;
    const senderOrganizationIds = new Set(
      senderMemberships.map(({ organizationId }) => organizationId)
    );
    if (
      !receiver.organizationMembers.some(({ organizationId }) =>
        senderOrganizationIds.has(organizationId)
      )
    ) {
      return;
    }

    if (event === "dm_typing") dmTypingTargets.add(otherUserId);
    else dmTypingTargets.delete(otherUserId);
    io.to(`user:${otherUserId}`).emit(event, { userId });
  };

  socket.on("dm_typing", (payload: { otherUserId?: unknown }) => {
    void forwardDirectTyping(payload?.otherUserId, "dm_typing").catch((err) => {
      console.error("[Socket] Could not forward direct-message typing:", err);
    });
  });
  socket.on("dm_stop_typing", (payload: { otherUserId?: unknown }) => {
    void forwardDirectTyping(payload?.otherUserId, "dm_stop_typing").catch((err) => {
      console.error("[Socket] Could not forward direct-message stop-typing:", err);
    });
  });

  // ── Disconnect: Redis + live broadcast ─────────────────────────────────
  socket.on("disconnect", async () => {
    dmTypingTargets.forEach((otherUserId) => {
      io.to(`user:${otherUserId}`).emit("dm_stop_typing", { userId });
    });
    await setOffline(userId);
    let stillOnline = false;
    try {
      stillOnline = (await io.in(`user:${userId}`).fetchSockets()).length > 0;
    } catch {
      stillOnline = false;
    }
    if (!stillOnline) {
      io.to("global:chat").emit("user_presence", { userId, isOnline: false });
      memberships.forEach(({ projectId }) =>
        io.to(`project:${projectId}`).emit("user_presence", { userId, isOnline: false })
      );
    }
  });
}

export function getIO(): Server {
  if (!io) throw new Error("Socket.io not initialised — call initSocket first");
  return io;
}

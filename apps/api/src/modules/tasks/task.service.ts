import { prisma } from "../../config/prisma.js";
import { CreateTaskInput, TaskReviewInput, UpdateTaskInput } from "./task.validation.js";
import { createNotification } from "../notifications/notification.service.js";
import { getIO } from "../../sockets/socket.js";
import { awardPoints } from "../gamification/gamification.service.js";

async function notifyProjectReviewers(projectId: string, submitterId: string, taskId: string, title: string) {
  try {
    const reviewers = await prisma.projectMember.findMany({
      where: {
        projectId,
        userId: { not: submitterId },
        user: { is: { systemRole: "admin" } },
      },
      select: { userId: true },
    });
    await Promise.all(
      reviewers.map(async ({ userId }) => {
        try {
          await createNotification(
            userId,
            "TASK_REVIEW_REQUESTED",
            `"${title}" was submitted for review.`,
            taskId
          );
        } catch (error) {
          console.error(`[TaskReview] Failed to notify reviewer ${userId}:`, error);
        }
      })
    );
  } catch (error) {
    console.error(`[TaskReview] Failed to find reviewers for task ${taskId}:`, error);
  }
}

async function ensureAssignableProjectMember(
  projectId: string,
  callerId: string,
  callerProjectRole: string,
  assigneeId: string
) {
  const caller = await prisma.user.findUnique({
    where: { id: callerId },
    select: { systemRole: true },
  });
  const canAssign =
    caller?.systemRole === "admin" ||
    callerProjectRole === "owner" ||
    callerProjectRole === "admin";

  if (!canAssign) {
    throw new Error("Only admins and project owners can assign tasks.");
  }

  const assignedMember = await prisma.projectMember.findUnique({
    where: {
      userId_projectId: {
        userId: assigneeId,
        projectId,
      },
    },
  });

  if (assignedMember) {
    return;
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });

  let organizationId = project?.organizationId ?? null;
  if (!organizationId) {
    const callerOrgs = await prisma.organizationMember.findMany({
      where: { userId: callerId },
      select: { organizationId: true },
    });
    if (callerOrgs.length === 1) {
      organizationId = callerOrgs[0].organizationId;
    }
  }

  const assignee = await prisma.user.findFirst({
    where: {
      id: assigneeId,
      isActive: true,
      ...(organizationId
        ? { organizationMembers: { some: { organizationId } } }
        : {}),
    },
    select: { id: true },
  });

  if (!assignee) {
    throw new Error("The assigned user must be an active member of this workspace");
  }

  await prisma.projectMember.create({
    data: {
      projectId,
      userId: assigneeId,
      role: "member",
    },
  });
}

export async function createTask(
  projectId: string,
  userId: string,
  data: CreateTaskInput
) {
  // 1. Make sure the project exists
  const project = await prisma.project.findUnique({
    where: {
      id: projectId,
    },
  });

  if (!project) {
    throw new Error("Project not found");
  }

  // 2. Only project members can create tasks
  const member = await prisma.projectMember.findUnique({
    where: {
      userId_projectId: {
        userId,
        projectId,
      },
    },
  });

  if (!member) {
    throw new Error("You are not a member of this project");
  }

  // 3. If assigned to someone, verify permission & auto-add active workspace members to project
  if (data.assignedToId) {
    await ensureAssignableProjectMember(projectId, userId, member.role, data.assignedToId);
  }

  // 4. Create the task
  const task = await prisma.task.create({
    data: {
      title: data.title,
      description: data.description,
      status: data.status,
      priority: data.priority,
      dueDate: data.dueDate
        ? new Date(data.dueDate)
        : undefined,
      points: data.points,
      projectId,
      createdById: userId,
      assignedToId: data.assignedToId,
      reviewSubmittedAt: data.status === "in_review" ? new Date() : undefined,
      reviewSubmittedById: data.status === "in_review" ? userId : undefined,
    },
  });

  // 5. Notify assigned user + other project members
  if (data.assignedToId) {
    await createNotification(
      data.assignedToId,
      "TASK_ASSIGNED",
      `You have been assigned a new task: ${task.title}`,
      task.id
    );
  }

  if (data.status === "in_review") {
    await notifyProjectReviewers(projectId, userId, task.id, task.title);
  }

  try {
    const otherMembers = await prisma.projectMember.findMany({
      where: {
        projectId,
        userId: {
          notIn: [userId, ...(data.assignedToId ? [data.assignedToId] : [])],
        },
      },
      select: { userId: true },
    });

    await Promise.all(
      otherMembers.map((m) =>
        createNotification(
          m.userId,
          "TASK_CREATED",
          `New task "${task.title}" created in ${project.name}`,
          task.id
        )
      )
    );
  } catch (err) {
    console.error("[Task] Failed to notify project members on task creation:", err);
  }

  // 6. Broadcast to project room
  try { getIO().to(`project:${projectId}`).emit("task_updated", { action: "created", task }); } catch { /* socket not ready */ }

  return task;
}



export async function getProjectTasks(
  projectId: string,
  userId: string
) {
  const project = await prisma.project.findUnique({
    where: {
      id: projectId,
    },
  });

  if (!project) {
    throw new Error("Project not found");
  }

  const member = await prisma.projectMember.findUnique({
    where: {
      userId_projectId: {
        userId,
        projectId,
      },
    },
  });

  if (!member) {
    throw new Error("You are not a member of this project");
  }

  return prisma.task.findMany({
    where: {
      projectId,
      isArchived: false,
    },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
          avatar: true,
          position: true,
        },
      },
      assignedTo: {
        select: {
          id: true,
          name: true,
          email: true,
          avatar: true,
          position: true,
          isOnline: true,
        },
      },
      attachments: {
        select: {
          id: true,
          fileName: true,
          originalName: true,
          mimeType: true,
          fileSize: true,
          fileUrl: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}



export async function getTaskById(
  taskId: string,
  userId: string
) {
  const task = await prisma.task.findUnique({
    where: {
      id: taskId,
    },
    include: {
      project: true,

      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
          avatar: true,
          position: true,
        },
      },

      assignedTo: {
        select: {
          id: true,
          name: true,
          email: true,
          avatar: true,
          position: true,
          isOnline: true,
        },
      },

      attachments: {
        select: {
          id: true,
          fileName: true,
          originalName: true,
          mimeType: true,
          fileSize: true,
          fileUrl: true,
          createdAt: true,
        },
      },
    },
  });

  if (!task) {
    throw new Error("Task not found");
  }
  const member = await prisma.projectMember.findUnique({
    where: {
      userId_projectId: {
        userId,
        projectId: task.projectId,
      },
    },
  });

  if (!member) {
    throw new Error("You are not a member of this project");
  }

  return task;
}

export async function updateTask(
  taskId: string,
  userId: string,
  data: UpdateTaskInput
) {
  const task = await prisma.task.findUnique({
    where: {
      id: taskId,
    },
  });

  if (!task) {
    throw new Error("Task not found");
  }
  if (task.isArchived) {
    throw new Error("Restore this task before editing it");
  }

  const member = await prisma.projectMember.findUnique({
    where: {
      userId_projectId: {
        userId,
        projectId: task.projectId,
      },
    },
  });

  if (!member) {
    throw new Error("You are not a member of this project");
  }

  // Only project admins/owners can approve a task (move to "done")
  if (data.status === "done" && task.status !== "done") {
    const caller = await prisma.user.findUnique({
      where: { id: userId },
      select: { systemRole: true },
    });
    const canApprove =
      caller?.systemRole === "admin" ||
      member.role === "owner" ||
      member.role === "admin";

    if (!canApprove) {
      throw new Error(
        "Only project admins or owners can approve tasks. Submit for review and ask your admin to approve."
      );
    }
  }

  if (data.assignedToId) {
    await ensureAssignableProjectMember(task.projectId, userId, member.role, data.assignedToId);
  }

  const submittingForReview = data.status === "in_review" && task.status !== "in_review";
  const leavingReview = data.status !== undefined && data.status !== "in_review" && task.status === "in_review";

  const updated = await prisma.task.update({
    where: { id: taskId },
    data: {
      title: data.title,
      description: data.description,
      status: data.status,
      reviewSubmittedAt: submittingForReview ? new Date() : leavingReview ? null : undefined,
      reviewSubmittedById: submittingForReview ? userId : leavingReview ? null : undefined,
      priority: data.priority,
      dueDate:
        data.dueDate === undefined
          ? undefined
          : data.dueDate === null
            ? null
            : new Date(data.dueDate),
      points: data.points,
      assignedToId:
        data.assignedToId === undefined
          ? undefined
          : data.assignedToId,
    },
  });

  if (data.status === "done" && task.status !== "done") {
    const assigneeId = updated.assignedToId ?? task.assignedToId;
    if (assigneeId) {
      await awardPoints(assigneeId, 50);
    }
  }

  if (submittingForReview) {
    await notifyProjectReviewers(task.projectId, userId, updated.id, updated.title);
  }

  try { getIO().to(`project:${updated.projectId}`).emit("task_updated", { action: "updated", task: updated }); } catch { /* socket not ready */ }

  return updated;
}

export async function getTaskReviewQueue(userId: string) {
  const tasks = await prisma.task.findMany({
    where: {
      status: "in_review",
      isArchived: false,
      project: { members: { some: { userId } } },
    },
    include: {
      project: { select: { id: true, name: true, color: true } },
      assignedTo: { select: { id: true, name: true, avatar: true } },
      reviewSubmittedBy: { select: { id: true, name: true } },
      attachments: {
        select: {
          id: true,
          fileName: true,
          originalName: true,
          mimeType: true,
          fileSize: true,
          fileUrl: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
      comments: {
        select: {
          id: true,
          content: true,
          createdAt: true,
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
      reviews: {
        include: { reviewer: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });

  return tasks.sort((a, b) =>
    (a.reviewSubmittedAt ?? a.updatedAt).getTime() -
    (b.reviewSubmittedAt ?? b.updatedAt).getTime()
  );
}

export async function reviewTask(taskId: string, reviewerId: string, input: TaskReviewInput) {
  if (input.decision === "changes_requested" && !input.feedback?.trim()) {
    throw new Error("Feedback is required when requesting changes");
  }

  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      title: true,
      projectId: true,
      status: true,
      isArchived: true,
      assignedToId: true,
    },
  });

  if (!task) throw new Error("Task not found");
  if (task.isArchived || task.status !== "in_review") {
    throw new Error("Task is no longer waiting for review");
  }

  const membership = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId: reviewerId, projectId: task.projectId } },
  });
  if (!membership) throw new Error("You are not a member of this project");

  const nextStatus = input.decision === "approved" ? "done" : "in_progress";
  const reviewedTask = await prisma.$transaction(async (tx) => {
    const updateResult = await tx.task.updateMany({
      where: { id: taskId, status: "in_review", isArchived: false },
      data: { status: nextStatus, reviewSubmittedAt: null, reviewSubmittedById: null },
    });
    if (updateResult.count !== 1) {
      throw new Error("Task is no longer waiting for review");
    }

    await tx.taskReview.create({
      data: {
        taskId,
        reviewerId,
        decision: input.decision,
        feedback: input.feedback?.trim() || null,
      },
    });

    return tx.task.findUniqueOrThrow({
      where: { id: taskId },
      include: {
        project: { select: { id: true, name: true, color: true } },
        assignedTo: { select: { id: true, name: true, avatar: true } },
      },
    });
  });

  if (input.decision === "approved" && task.assignedToId) {
    await awardPoints(task.assignedToId, 50);
  }

  if (task.assignedToId && task.assignedToId !== reviewerId) {
    const message = input.decision === "approved"
      ? `"${task.title}" was approved.`
      : `"${task.title}" needs changes: ${input.feedback?.trim() ?? ""}`;
    try {
      await createNotification(task.assignedToId, "TASK_REVIEW_DECISION", message, task.id);
    } catch (error) {
      console.error(`[TaskReview] Failed to notify assignee ${task.assignedToId}:`, error);
    }
  }

  try {
    getIO().to(`project:${task.projectId}`).emit("task_updated", { action: "reviewed", task: reviewedTask });
  } catch {
    // Socket may not be initialized in tests or during startup.
  }

  return reviewedTask;
}

export async function deleteTask(
  taskId: string,
  userId: string
) {
  const task = await prisma.task.findUnique({
    where: {
      id: taskId,
    },
  });

  if (!task) {
    throw new Error("Task not found");
  }

  const member = await prisma.projectMember.findUnique({
    where: {
      userId_projectId: {
        userId,
        projectId: task.projectId,
      },
    },
  });

  if (!member) {
    throw new Error("You are not a member of this project");
  }

  await prisma.task.delete({ where: { id: taskId } });

  try { getIO().to(`project:${task.projectId}`).emit("task_updated", { action: "deleted", taskId }); } catch { /* socket not ready */ }

  return true;
}

export async function getArchivedTasks(userId: string) {
  return prisma.task.findMany({
    where: {
      isArchived: true,
      project: {
        members: { some: { userId } },
      },
    },
    include: {
      project: { select: { id: true, name: true, color: true } },
      assignedTo: { select: { id: true, name: true, avatar: true } },
    },
    orderBy: { archivedAt: "desc" },
  });
}

export async function archiveTask(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) throw new Error("Task not found");
  if (task.status !== "done") throw new Error("Only completed tasks can be archived");

  const member = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId, projectId: task.projectId } },
  });
  if (!member) throw new Error("You are not a member of this project");
  if (task.isArchived) throw new Error("Task is already archived");

  const archived = await prisma.task.update({
    where: { id: taskId },
    data: { isArchived: true, archivedAt: new Date() },
  });

  try {
    getIO().to(`project:${task.projectId}`).emit("task_updated", {
      action: "updated",
      task: archived,
    });
  } catch (error) {
    console.error("[Task] Failed to broadcast archive update:", error);
  }

  return archived;
}

export async function restoreTask(taskId: string, userId: string) {
  const task = await prisma.task.findUnique({ where: { id: taskId } });
  if (!task) throw new Error("Task not found");

  const member = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId, projectId: task.projectId } },
  });
  if (!member) throw new Error("You are not a member of this project");
  if (!task.isArchived) throw new Error("Task is not archived");

  const restored = await prisma.task.update({
    where: { id: taskId },
    data: { isArchived: false, archivedAt: null },
  });

  try {
    getIO().to(`project:${task.projectId}`).emit("task_updated", {
      action: "updated",
      task: restored,
    });
  } catch (error) {
    console.error("[Task] Failed to broadcast restore update:", error);
  }

  return restored;
}

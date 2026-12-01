import { Request, Response } from "express";
import {
  createTask,
  getProjectTasks,
  getTaskById,
  updateTask,
  deleteTask,
  getArchivedTasks as getArchivedTasksService,
  archiveTask as archiveTaskService,
  restoreTask as restoreTaskService,
  getTaskReviewQueue as getTaskReviewQueueService,
  reviewTask as reviewTaskService,
} from "./task.service.js";
import { createTaskSchema, taskReviewSchema, updateTaskSchema } from "./task.validation.js";

export async function create(
  req: Request,
  res: Response
) {
  try {
    const body = createTaskSchema.parse(req.body);

    const task = await createTask(
      req.params.projectId as string,
      req.user!.userId,
      body
    );

    return res.status(201).json({
      success: true,
      task,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Something went wrong",
    });
  }
}

export async function getAll(
  req: Request,
  res: Response
) {
  try {
    const tasks = await getProjectTasks(
      req.params.projectId as string,
      req.user!.userId
    );

    return res.json({
      success: true,
      tasks,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Something went wrong";

    if (message === "Project not found") {
      return res.status(404).json({
        success: false,
        message,
      });
    }

    return res.status(403).json({
      success: false,
      message,
    });
  }
}



export async function getOne(
  req: Request,
  res: Response
) {
  try {
    const task = await getTaskById(
      req.params.taskId as string,
      req.user!.userId
    );

    return res.json({
      success: true,
      task,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Something went wrong";

    const status =
      message === "Task not found" ? 404 : 403;

    return res.status(status).json({
      success: false,
      message,
    });
  }
}

export async function update(
  req: Request,
  res: Response
) {
  try {
    const body = updateTaskSchema.parse(req.body);

    const task = await updateTask(
      req.params.taskId as string,
      req.user!.userId,
      body
    );

    return res.json({
      success: true,
      task,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Something went wrong";

    const status =
      message === "Task not found" ? 404 : 403;

    return res.status(status).json({
      success: false,
      message,
    });
  }
}

export async function remove(
  req: Request,
  res: Response
) {
  try {
    await deleteTask(
      req.params.taskId as string,
      req.user!.userId
    );

    return res.json({
      success: true,
      message: "Task deleted successfully",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong";

    const status = message === "Task not found" ? 404 : 403;

    return res.status(status).json({
      success: false,
      message,
    });
  }
}

export async function getArchived(req: Request, res: Response) {
  try {
    const tasks = await getArchivedTasksService(req.user!.userId);
    return res.json({ success: true, tasks });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Failed to fetch archived tasks",
    });
  }
}

export async function archive(req: Request, res: Response) {
  try {
    const task = await archiveTaskService(
      req.params.taskId as string,
      req.user!.userId
    );
    return res.json({ success: true, task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to archive task";
    return res.status(message === "Task not found" ? 404 : 400).json({
      success: false,
      message,
    });
  }
}

export async function restore(req: Request, res: Response) {
  try {
    const task = await restoreTaskService(
      req.params.taskId as string,
      req.user!.userId
    );
    return res.json({ success: true, task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to restore task";
    return res.status(message === "Task not found" ? 404 : 400).json({
      success: false,
      message,
    });
  }
}

export async function getReviewQueue(req: Request, res: Response) {
  try {
    const tasks = await getTaskReviewQueueService(req.user!.userId);
    return res.json({ success: true, tasks });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Failed to fetch task review queue",
    });
  }
}

export async function review(req: Request, res: Response) {
  try {
    const body = taskReviewSchema.parse(req.body);
    const task = await reviewTaskService(
      req.params.taskId as string,
      req.user!.userId,
      body
    );
    return res.json({ success: true, task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to review task";
    const status =
      message === "Task not found" ? 404 :
      message === "You are not a member of this project" ? 403 :
      message === "Task is no longer waiting for review" ? 409 :
      400;
    return res.status(status).json({ success: false, message });
  }
}
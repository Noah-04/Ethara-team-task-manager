import { Router } from "express";
import { prisma } from "../db";
import { authenticate, currentUser, ensureProjectAdmin } from "../middleware/auth";
import { AppError, asyncHandler } from "../middleware/errors";
import { taskUpdateSchema } from "../validation";

const router = Router();

const taskInclude = {
  project: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true, email: true, role: true } },
  createdBy: { select: { id: true, name: true, email: true, role: true } }
};

async function getTask(taskId: string) {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: taskInclude
  });

  if (!task) {
    throw new AppError(404, "Task not found.");
  }

  return task;
}

async function ensureAssigneeIsMember(projectId: string, assigneeId: string | null | undefined) {
  if (!assigneeId) {
    return;
  }

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: assigneeId } },
    select: { id: true }
  });

  if (!membership) {
    throw new AppError(400, "Assignee must be a project member.");
  }
}

router.patch(
  "/:taskId",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const existing = await getTask(req.params.taskId);
    const data = taskUpdateSchema.parse(req.body);
    const requestKeys = Object.keys(req.body ?? {});
    const isOnlyStatusUpdate = requestKeys.length === 1 && requestKeys[0] === "status";

    if (user.role !== "ADMIN") {
      const membership = await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: existing.projectId, userId: user.id } },
        select: { role: true }
      });

      const canManageProject = membership?.role === "ADMIN";
      const canUpdateOwnStatus = existing.assigneeId === user.id && isOnlyStatusUpdate;

      if (!canManageProject && !canUpdateOwnStatus) {
        throw new AppError(403, "You can only update status for tasks assigned to you.");
      }
    }

    await ensureAssigneeIsMember(existing.projectId, data.assigneeId);

    const task = await prisma.task.update({
      where: { id: existing.id },
      data,
      include: taskInclude
    });

    res.json({ task });
  })
);

router.delete(
  "/:taskId",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const task = await getTask(req.params.taskId);
    await ensureProjectAdmin(task.projectId, user);
    await prisma.task.delete({ where: { id: task.id } });
    res.status(204).send();
  })
);

export default router;

import { Prisma } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db";
import { authenticate, currentUser, ensureProjectAccess, ensureProjectAdmin, requireAdmin } from "../middleware/auth";
import { AppError, asyncHandler } from "../middleware/errors";
import {
  memberCreateSchema,
  memberUpdateSchema,
  projectCreateSchema,
  projectUpdateSchema,
  taskCreateSchema
} from "../validation";

const router = Router();

const projectInclude = {
  owner: { select: { id: true, name: true, email: true, role: true } },
  members: {
    include: {
      user: { select: { id: true, name: true, email: true, role: true } }
    },
    orderBy: { createdAt: "asc" as const }
  },
  tasks: {
    include: {
      assignee: { select: { id: true, name: true, email: true, role: true } },
      createdBy: { select: { id: true, name: true, email: true, role: true } }
    },
    orderBy: { createdAt: "desc" as const }
  }
};

async function ensureAssigneeIsMember(projectId: string, assigneeId: string | null) {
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

router.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const where: Prisma.ProjectWhereInput =
      user.role === "ADMIN"
        ? {}
        : {
            members: {
              some: { userId: user.id }
            }
          };

    const projects = await prisma.project.findMany({
      where,
      include: projectInclude,
      orderBy: { updatedAt: "desc" }
    });

    res.json({ projects });
  })
);

router.post(
  "/",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const data = projectCreateSchema.parse(req.body);

    const project = await prisma.project.create({
      data: {
        name: data.name,
        description: data.description,
        dueDate: data.dueDate,
        ownerId: user.id,
        members: {
          create: {
            userId: user.id,
            role: "ADMIN"
          }
        }
      },
      include: projectInclude
    });

    res.status(201).json({ project });
  })
);

router.get(
  "/:projectId",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    await ensureProjectAccess(req.params.projectId, user);

    const project = await prisma.project.findUnique({
      where: { id: req.params.projectId },
      include: projectInclude
    });

    if (!project) {
      throw new AppError(404, "Project not found.");
    }

    res.json({ project });
  })
);

router.patch(
  "/:projectId",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    await ensureProjectAdmin(req.params.projectId, user);
    const data = projectUpdateSchema.parse(req.body);

    const project = await prisma.project.update({
      where: { id: req.params.projectId },
      data,
      include: projectInclude
    });

    res.json({ project });
  })
);

router.delete(
  "/:projectId",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    await ensureProjectAdmin(req.params.projectId, user);
    await prisma.project.delete({ where: { id: req.params.projectId } });
    res.status(204).send();
  })
);

router.post(
  "/:projectId/members",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const projectId = req.params.projectId;
    await ensureProjectAdmin(projectId, user);
    const data = memberCreateSchema.parse(req.body);

    const member = await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: data.userId } },
      create: { projectId, userId: data.userId, role: data.role },
      update: { role: data.role },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } }
      }
    });

    res.status(201).json({ member });
  })
);

router.patch(
  "/:projectId/members/:memberId",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    await ensureProjectAdmin(req.params.projectId, user);
    const data = memberUpdateSchema.parse(req.body);

    const member = await prisma.projectMember.update({
      where: { id: req.params.memberId, projectId: req.params.projectId },
      data,
      include: {
        user: { select: { id: true, name: true, email: true, role: true } }
      }
    });

    res.json({ member });
  })
);

router.delete(
  "/:projectId/members/:memberId",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    await ensureProjectAdmin(req.params.projectId, user);
    const member = await prisma.projectMember.findFirst({
      where: { id: req.params.memberId, projectId: req.params.projectId }
    });

    if (!member) {
      throw new AppError(404, "Member not found.");
    }

    const project = await prisma.project.findUnique({ where: { id: req.params.projectId }, select: { ownerId: true } });
    if (project?.ownerId === member.userId) {
      throw new AppError(400, "Project owner cannot be removed.");
    }

    await prisma.projectMember.delete({ where: { id: req.params.memberId } });
    res.status(204).send();
  })
);

router.get(
  "/:projectId/tasks",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    await ensureProjectAccess(req.params.projectId, user);

    const tasks = await prisma.task.findMany({
      where: { projectId: req.params.projectId },
      include: {
        assignee: { select: { id: true, name: true, email: true, role: true } },
        createdBy: { select: { id: true, name: true, email: true, role: true } }
      },
      orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }]
    });

    res.json({ tasks });
  })
);

router.post(
  "/:projectId/tasks",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const projectId = req.params.projectId;
    await ensureProjectAdmin(projectId, user);
    const data = taskCreateSchema.parse(req.body);
    await ensureAssigneeIsMember(projectId, data.assigneeId);

    const task = await prisma.task.create({
      data: {
        title: data.title,
        description: data.description,
        status: data.status,
        priority: data.priority,
        dueDate: data.dueDate,
        assigneeId: data.assigneeId,
        projectId,
        createdById: user.id
      },
      include: {
        assignee: { select: { id: true, name: true, email: true, role: true } },
        createdBy: { select: { id: true, name: true, email: true, role: true } }
      }
    });

    res.status(201).json({ task });
  })
);

export default router;

import { Prisma } from "@prisma/client";
import { Router } from "express";
import { prisma } from "../db";
import { authenticate, currentUser } from "../middleware/auth";
import { asyncHandler } from "../middleware/errors";

const router = Router();

router.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const now = new Date();
    const visibleTaskWhere: Prisma.TaskWhereInput =
      user.role === "ADMIN"
        ? {}
        : {
            OR: [
              { assigneeId: user.id },
              {
                project: {
                  members: {
                    some: { userId: user.id }
                  }
                }
              }
            ]
          };

    const [total, todo, inProgress, done, overdue, recentTasks, projects] = await Promise.all([
      prisma.task.count({ where: visibleTaskWhere }),
      prisma.task.count({ where: { ...visibleTaskWhere, status: "TODO" } }),
      prisma.task.count({ where: { ...visibleTaskWhere, status: "IN_PROGRESS" } }),
      prisma.task.count({ where: { ...visibleTaskWhere, status: "DONE" } }),
      prisma.task.count({ where: { ...visibleTaskWhere, status: { not: "DONE" }, dueDate: { lt: now } } }),
      prisma.task.findMany({
        where: visibleTaskWhere,
        include: {
          project: { select: { id: true, name: true } },
          assignee: { select: { id: true, name: true, email: true } }
        },
        orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
        take: 8
      }),
      prisma.project.findMany({
        where:
          user.role === "ADMIN"
            ? {}
            : {
                members: {
                  some: { userId: user.id }
                }
              },
        include: {
          _count: { select: { tasks: true, members: true } },
          tasks: { select: { status: true } }
        },
        orderBy: { updatedAt: "desc" },
        take: 6
      })
    ]);

    res.json({
      counts: { total, todo, inProgress, done, overdue },
      recentTasks,
      projects
    });
  })
);

export default router;

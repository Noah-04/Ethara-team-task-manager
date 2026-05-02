import { Router } from "express";
import { prisma } from "../db";
import { authenticate } from "../middleware/auth";
import { asyncHandler } from "../middleware/errors";

const router = Router();

router.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const users = await prisma.user.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } }
            ]
          }
        : undefined,
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: "asc" },
      take: 50
    });

    res.json({ users });
  })
);

export default router;

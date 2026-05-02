import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { Role } from "@prisma/client";
import { prisma } from "../db";
import { env } from "../env";
import { AppError } from "./errors";

type JwtPayload = {
  sub: string;
};

export function signToken(user: { id: string; role: Role }) {
  return jwt.sign({ role: user.role }, env.jwtSecret, {
    subject: user.id,
    expiresIn: "7d"
  });
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;

  if (!token) {
    return next(new AppError(401, "Authentication required."));
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, name: true, email: true, role: true }
    });

    if (!user) {
      return next(new AppError(401, "User no longer exists."));
    }

    req.user = user;
    return next();
  } catch {
    return next(new AppError(401, "Invalid or expired token."));
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== "ADMIN") {
    return next(new AppError(403, "Admin access required."));
  }

  return next();
}

export function currentUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "Authentication required.");
  }

  return req.user;
}

export async function ensureProjectAccess(projectId: string, user: NonNullable<Request["user"]>) {
  if (user.role === "ADMIN") {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) {
      throw new AppError(404, "Project not found.");
    }
    return;
  }

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
    select: { id: true }
  });

  if (!membership) {
    throw new AppError(404, "Project not found.");
  }
}

export async function ensureProjectAdmin(projectId: string, user: NonNullable<Request["user"]>) {
  if (user.role === "ADMIN") {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) {
      throw new AppError(404, "Project not found.");
    }
    return;
  }

  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.id } },
    select: { role: true }
  });

  if (!membership) {
    throw new AppError(404, "Project not found.");
  }

  if (membership.role !== "ADMIN") {
    throw new AppError(403, "Project admin access required.");
  }
}

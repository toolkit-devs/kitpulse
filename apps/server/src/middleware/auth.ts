import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "@kit-pulse/database";

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ success: false, error: "Token não fornecido" });
    return;
  }

  const token = header.slice(7);

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string; role?: string };
    req.userId = payload.userId;
    req.userRole = payload.role;
    next();
  } catch {
    res.status(401).json({ success: false, error: "Token inválido" });
  }
}

export function requireRole(...roles: string[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.userRole && roles.includes(req.userRole)) {
      return next();
    }

    // Fallback: check DB if role not in JWT (tokens emitidos antes da atualização)
    if (req.userId) {
      const user = await prisma.user.findUnique({
        where: { id: req.userId },
        select: { role: true },
      });
      if (user && roles.includes(user.role)) {
        req.userRole = user.role;
        return next();
      }
    }

    res.status(403).json({ success: false, error: "Sem permissão para esta ação" });
  };
}

export async function verifyStudyOwnership(studyId: string, userId: string) {
  return prisma.study.findFirst({ where: { id: studyId, createdById: userId } });
}

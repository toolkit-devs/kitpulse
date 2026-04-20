import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "@kit-pulse/database";
import { z } from "zod";
import { authenticate, AuthRequest, requireRole } from "../middleware/auth";

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

authRouter.post("/register", async (req, res) => {
  try {
    const body = registerSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email: body.email } });

    if (existing) {
      res.status(400).json({ success: false, error: "Email já cadastrado" });
      return;
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await prisma.user.create({
      data: { name: body.name, email: body.email, passwordHash },
      select: { id: true, name: true, email: true, role: true },
    });

    const token = jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET!, {
      expiresIn: "7d",
    });

    res.status(201).json({ success: true, data: { user, token } });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Register error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

authRouter.post("/login", async (req, res) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });

    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      res.status(401).json({ success: false, error: "Credenciais inválidas" });
      return;
    }

    const token = jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET!, {
      expiresIn: "7d",
    });

    res.json({
      success: true,
      data: {
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
        token,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Login error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

authRouter.get("/me", authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, name: true, email: true, role: true, avatarUrl: true },
    });

    if (!user) {
      res.status(404).json({ success: false, error: "Usuário não encontrado" });
      return;
    }

    res.json({ success: true, data: user });
  } catch (error) {
    console.error("Me error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// ===== ADMIN: CRUD de usuários =====

const createUserSchema = z.object({
  name: z.string().min(2, "Nome precisa ter pelo menos 2 caracteres"),
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha precisa ter pelo menos 6 caracteres"),
  role: z.enum(["ADMIN", "RESEARCHER", "VIEWER"]).default("RESEARCHER"),
});

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
  role: z.enum(["ADMIN", "RESEARCHER", "VIEWER"]).optional(),
});

// LIST
authRouter.get("/users", authenticate, requireRole("ADMIN"), async (req: AuthRequest, res) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: users });
  } catch (error) {
    console.error("List users error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// CREATE
authRouter.post("/users", authenticate, requireRole("ADMIN"), async (req: AuthRequest, res) => {
  try {
    const body = createUserSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      return res.status(400).json({ success: false, error: "Email já cadastrado" });
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await prisma.user.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash,
        role: body.role,
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });

    res.status(201).json({ success: true, data: user });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ success: false, error: error.errors[0].message });
    }
    console.error("Create user error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// UPDATE
authRouter.put("/users/:userId", authenticate, requireRole("ADMIN"), async (req: AuthRequest, res) => {
  try {
    const userId = req.params.userId as string;
    const body = updateUserSchema.parse(req.body);

    if (body.role && userId === req.userId) {
      return res.status(400).json({ success: false, error: "Você não pode alterar sua própria role" });
    }

    if (body.email) {
      const existing = await prisma.user.findFirst({
        where: { email: body.email, NOT: { id: userId as string } },
      });
      if (existing) {
        return res.status(400).json({ success: false, error: "Email já em uso por outro usuário" });
      }
    }

    const updateData: Record<string, unknown> = {};
    if (body.name) updateData.name = body.name;
    if (body.email) updateData.email = body.email;
    if (body.role) updateData.role = body.role;
    if (body.password) updateData.passwordHash = await bcrypt.hash(body.password, 12);

    const user = await prisma.user.update({
      where: { id: userId as string },
      data: updateData,
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });

    res.json({ success: true, data: user });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ success: false, error: error.errors[0].message });
    }
    console.error("Update user error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// DELETE
authRouter.delete("/users/:userId", authenticate, requireRole("ADMIN"), async (req: AuthRequest, res) => {
  try {
    const userId = req.params.userId as string;

    if (userId === req.userId) {
      return res.status(400).json({ success: false, error: "Você não pode excluir sua própria conta" });
    }

    await prisma.user.delete({ where: { id: userId as string } });
    res.json({ success: true });
  } catch (error) {
    console.error("Delete user error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

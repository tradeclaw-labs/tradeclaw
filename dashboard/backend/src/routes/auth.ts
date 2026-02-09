/**
 * Authentication Routes
 * User registration, login, and profile management.
 */

import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { execute, queryOne } from "../db";
import { generateToken, authMiddleware, AuthRequest } from "../middleware/auth";
import { logger } from "../utils/logger";

export const authRouter = Router();

// Validation schemas
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  displayName: z.string().min(1).max(100).optional(),
  walletAddress: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

// ─── Register ─────────────────────────────────────────────────
authRouter.post("/register", async (req: Request, res: Response) => {
  try {
    const body = registerSchema.parse(req.body);

    // Check if email already exists
    const existing = await queryOne(
      "SELECT id FROM users WHERE email = ?",
      [body.email]
    );
    if (existing) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }

    // Hash password
    const passwordHash = await bcrypt.hash(body.password, 12);
    const userId = uuidv4();

    await execute(
      `INSERT INTO users (id, email, password_hash, display_name, wallet_address)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, body.email, passwordHash, body.displayName || null, body.walletAddress || null]
    );

    const token = generateToken(userId, body.email);

    logger.info(`User registered: ${body.email}`);
    res.status(201).json({
      token,
      user: {
        id: userId,
        email: body.email,
        displayName: body.displayName,
      },
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: error.errors });
      return;
    }
    logger.error("Registration error:", error);
    res.status(500).json({ error: "Registration failed" });
  }
});

// ─── Login ────────────────────────────────────────────────────
authRouter.post("/login", async (req: Request, res: Response) => {
  try {
    const body = loginSchema.parse(req.body);

    const user = await queryOne(
      "SELECT id, email, password_hash, display_name FROM users WHERE email = ?",
      [body.email]
    );

    if (!user) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const validPassword = await bcrypt.compare(body.password, user.password_hash);
    if (!validPassword) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const token = generateToken(user.id, user.email);

    logger.info(`User logged in: ${user.email}`);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
      },
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: error.errors });
      return;
    }
    logger.error("Login error:", error);
    res.status(500).json({ error: "Login failed" });
  }
});

// ─── Profile ──────────────────────────────────────────────────
authRouter.get(
  "/profile",
  authMiddleware,
  async (req: AuthRequest, res: Response) => {
    try {
      const user = await queryOne(
        "SELECT id, email, display_name, wallet_address, is_public, created_at FROM users WHERE id = ?",
        [req.userId]
      );

      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      res.json({ user });
    } catch (error) {
      logger.error("Profile error:", error);
      res.status(500).json({ error: "Failed to fetch profile" });
    }
  }
);

// ─── Update Profile ───────────────────────────────────────────
authRouter.put(
  "/profile",
  authMiddleware,
  async (req: AuthRequest, res: Response) => {
    try {
      const { displayName, walletAddress, isPublic } = req.body;

      await execute(
        `UPDATE users SET
          display_name = COALESCE(?, display_name),
          wallet_address = COALESCE(?, wallet_address),
          is_public = COALESCE(?, is_public),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [displayName || null, walletAddress || null, isPublic ?? null, req.userId]
      );

      res.json({ message: "Profile updated" });
    } catch (error) {
      logger.error("Profile update error:", error);
      res.status(500).json({ error: "Update failed" });
    }
  }
);

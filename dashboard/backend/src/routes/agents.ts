/**
 * Agent Management Routes
 * CRUD for trading agents linked to OpenClaw instances.
 */

import { Router, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { query, queryOne, execute } from "../db";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { logger } from "../utils/logger";

export const agentsRouter = Router();
agentsRouter.use(authMiddleware);

// ─── List Agents ──────────────────────────────────────────────
agentsRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const agents = await query(
      "SELECT * FROM agents WHERE user_id = ? ORDER BY created_at DESC",
      [req.userId]
    );
    res.json({ agents });
  } catch (error) {
    logger.error("List agents error:", error);
    res.status(500).json({ error: "Failed to fetch agents" });
  }
});

// ─── Create Agent ─────────────────────────────────────────────
agentsRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const { name, config } = req.body;
    if (!name) {
      res.status(400).json({ error: "Agent name is required" });
      return;
    }

    const agentId = uuidv4();
    await execute(
      "INSERT INTO agents (id, user_id, name, config) VALUES (?, ?, ?, ?)",
      [agentId, req.userId, name, JSON.stringify(config || {})]
    );

    res.status(201).json({
      agent: { id: agentId, name, config, status: "stopped" },
    });
  } catch (error) {
    logger.error("Create agent error:", error);
    res.status(500).json({ error: "Failed to create agent" });
  }
});

// ─── Get Agent ────────────────────────────────────────────────
agentsRouter.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const agent = await queryOne(
      "SELECT * FROM agents WHERE id = ? AND user_id = ?",
      [req.params.id, req.userId]
    );

    if (!agent) {
      res.status(404).json({ error: "Agent not found" });
      return;
    }

    res.json({ agent });
  } catch (error) {
    logger.error("Get agent error:", error);
    res.status(500).json({ error: "Failed to fetch agent" });
  }
});

// ─── Update Agent ─────────────────────────────────────────────
agentsRouter.put("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const { name, config, status } = req.body;

    await execute(
      `UPDATE agents SET
        name = COALESCE(?, name),
        config = COALESCE(?, config),
        status = COALESCE(?, status)
      WHERE id = ? AND user_id = ?`,
      [
        name || null,
        config ? JSON.stringify(config) : null,
        status || null,
        req.params.id,
        req.userId,
      ]
    );

    res.json({ message: "Agent updated" });
  } catch (error) {
    logger.error("Update agent error:", error);
    res.status(500).json({ error: "Failed to update agent" });
  }
});

// ─── Delete Agent ─────────────────────────────────────────────
agentsRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    await execute(
      "DELETE FROM agents WHERE id = ? AND user_id = ?",
      [req.params.id, req.userId]
    );
    res.json({ message: "Agent deleted" });
  } catch (error) {
    logger.error("Delete agent error:", error);
    res.status(500).json({ error: "Failed to delete agent" });
  }
});

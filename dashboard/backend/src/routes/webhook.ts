/**
 * Webhook Routes
 * Receives trade events and notifications from OpenClaw agents and the trading engine.
 */

import { Router, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { execute } from "../db";
import { broadcast } from "../index";
import { logger } from "../utils/logger";

export const webhookRouter = Router();

// ─── Trade Webhook ────────────────────────────────────────────
webhookRouter.post("/trade", async (req: Request, res: Response) => {
  try {
    const {
      side,
      chain,
      token,
      amount,
      price,
      mode,
      strategy,
      result,
      userId,
      timestamp,
    } = req.body;

    if (!side || !chain || !token) {
      res.status(400).json({ error: "Missing required fields: side, chain, token" });
      return;
    }

    const tradeId = uuidv4();
    const inputToken = side === "buy" ? "USDC" : token;
    const outputToken = side === "buy" ? token : "USDC";

    await execute(
      `INSERT INTO trades (id, user_id, chain, side, input_token, output_token,
        input_amount, price, strategy, mode, tx_hash, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tradeId,
        userId || "system",
        chain,
        side,
        inputToken,
        outputToken,
        amount || 0,
        price || 0,
        strategy || "manual",
        mode || "simulation",
        result?.signature || result?.txHash || null,
        result?.success ? "completed" : "failed",
      ]
    );

    // Broadcast to connected WebSocket clients
    try {
      broadcast("trade", {
        id: tradeId,
        side,
        chain,
        token,
        amount,
        price,
        mode,
        strategy,
        timestamp: timestamp || new Date().toISOString(),
      });
    } catch {
      // broadcast may fail if server not fully initialized
    }

    logger.info(
      `Trade webhook: ${side} ${amount} ${token} on ${chain} (${mode})`
    );

    res.status(201).json({ id: tradeId, status: "recorded" });
  } catch (error) {
    logger.error("Trade webhook error:", error);
    res.status(500).json({ error: "Failed to record trade" });
  }
});

// ─── Notification Webhook ─────────────────────────────────────
webhookRouter.post("/notification", async (req: Request, res: Response) => {
  try {
    const { title, message, level, data, userId } = req.body;

    const notifId = uuidv4();
    await execute(
      `INSERT INTO notifications (id, user_id, title, message, level, data)
      VALUES (?, ?, ?, ?, ?, ?)`,
      [notifId, userId || null, title, message, level || "info", JSON.stringify(data || {})]
    );

    // Broadcast
    try {
      broadcast("notification", {
        id: notifId,
        title,
        message,
        level,
        timestamp: new Date().toISOString(),
      });
    } catch {
      // ignore
    }

    res.status(201).json({ id: notifId });
  } catch (error) {
    logger.error("Notification webhook error:", error);
    res.status(500).json({ error: "Failed to record notification" });
  }
});

// ─── Agent Status Webhook ─────────────────────────────────────
webhookRouter.post("/agent-status", async (req: Request, res: Response) => {
  try {
    const { agentId, status, trades, pnl } = req.body;

    if (!agentId) {
      res.status(400).json({ error: "agentId required" });
      return;
    }

    await execute(
      `UPDATE agents SET
        status = COALESCE(?, status),
        last_run = CURRENT_TIMESTAMP,
        total_trades = COALESCE(?, total_trades),
        total_pnl_usd = COALESCE(?, total_pnl_usd)
      WHERE id = ?`,
      [status || null, trades || null, pnl || null, agentId]
    );

    try {
      broadcast("agent-status", { agentId, status, trades, pnl });
    } catch {
      // ignore
    }

    res.json({ status: "updated" });
  } catch (error) {
    logger.error("Agent status webhook error:", error);
    res.status(500).json({ error: "Failed to update agent status" });
  }
});

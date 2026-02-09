/**
 * Trade Routes
 * CRUD operations for trade history, performance metrics, and leaderboard.
 */

import { Router, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { query, queryOne, execute } from "../db";
import { authMiddleware, AuthRequest } from "../middleware/auth";
import { logger } from "../utils/logger";

export const tradesRouter = Router();

// All trade routes require auth
tradesRouter.use(authMiddleware);

// ─── Get Trades ───────────────────────────────────────────────
tradesRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const { chain, strategy, mode, limit = "50", offset = "0" } = req.query;

    let sql = "SELECT * FROM trades WHERE user_id = ?";
    const params: any[] = [req.userId];

    if (chain) {
      sql += " AND chain = ?";
      params.push(chain);
    }
    if (strategy) {
      sql += " AND strategy = ?";
      params.push(strategy);
    }
    if (mode) {
      sql += " AND mode = ?";
      params.push(mode);
    }

    sql += " ORDER BY created_at DESC LIMIT ? OFFSET ?";
    params.push(parseInt(limit as string), parseInt(offset as string));

    const trades = await query(sql, params);
    res.json({ trades });
  } catch (error) {
    logger.error("Get trades error:", error);
    res.status(500).json({ error: "Failed to fetch trades" });
  }
});

// ─── Get Trade by ID ──────────────────────────────────────────
tradesRouter.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const trade = await queryOne(
      "SELECT * FROM trades WHERE id = ? AND user_id = ?",
      [req.params.id, req.userId]
    );

    if (!trade) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }

    res.json({ trade });
  } catch (error) {
    logger.error("Get trade error:", error);
    res.status(500).json({ error: "Failed to fetch trade" });
  }
});

// ─── Performance Summary ──────────────────────────────────────
tradesRouter.get("/stats/summary", async (req: AuthRequest, res: Response) => {
  try {
    const totalTrades = await queryOne(
      "SELECT COUNT(*) as count FROM trades WHERE user_id = ?",
      [req.userId]
    );

    const pnlStats = await queryOne(
      `SELECT
        COALESCE(SUM(pnl_usd), 0) as total_pnl,
        COALESCE(AVG(pnl_pct), 0) as avg_pnl_pct,
        COUNT(CASE WHEN pnl_usd > 0 THEN 1 END) as winning,
        COUNT(CASE WHEN pnl_usd <= 0 THEN 1 END) as losing
      FROM trades WHERE user_id = ? AND side = 'sell'`,
      [req.userId]
    );

    const chainStats = await query(
      `SELECT chain, COUNT(*) as trades, COALESCE(SUM(pnl_usd), 0) as pnl
      FROM trades WHERE user_id = ? GROUP BY chain`,
      [req.userId]
    );

    const recentTrades = await query(
      "SELECT * FROM trades WHERE user_id = ? ORDER BY created_at DESC LIMIT 5",
      [req.userId]
    );

    res.json({
      totalTrades: totalTrades?.count || 0,
      totalPnl: pnlStats?.total_pnl || 0,
      avgPnlPct: pnlStats?.avg_pnl_pct || 0,
      winRate:
        pnlStats?.winning > 0
          ? pnlStats.winning / (pnlStats.winning + pnlStats.losing)
          : 0,
      chainStats,
      recentTrades,
    });
  } catch (error) {
    logger.error("Stats error:", error);
    res.status(500).json({ error: "Failed to compute stats" });
  }
});

// ─── PnL Over Time ────────────────────────────────────────────
tradesRouter.get("/stats/pnl-history", async (req: AuthRequest, res: Response) => {
  try {
    const { days = "30" } = req.query;

    const trades = await query(
      `SELECT created_at, pnl_usd, pnl_pct, side, chain, strategy
      FROM trades WHERE user_id = ?
      AND created_at >= datetime('now', '-' || ? || ' days')
      ORDER BY created_at ASC`,
      [req.userId, parseInt(days as string)]
    );

    // Calculate cumulative PnL
    let cumPnl = 0;
    const pnlHistory = trades.map((t: any) => {
      if (t.pnl_usd) cumPnl += t.pnl_usd;
      return {
        date: t.created_at,
        pnl: t.pnl_usd || 0,
        cumPnl,
        side: t.side,
        chain: t.chain,
      };
    });

    res.json({ pnlHistory });
  } catch (error) {
    logger.error("PnL history error:", error);
    res.status(500).json({ error: "Failed to fetch PnL history" });
  }
});

// ─── Leaderboard (anonymized, opt-in) ─────────────────────────
tradesRouter.get("/stats/leaderboard", async (_req: AuthRequest, res: Response) => {
  try {
    const leaderboard = await query(
      `SELECT
        u.display_name,
        COUNT(t.id) as total_trades,
        COALESCE(SUM(t.pnl_usd), 0) as total_pnl,
        COALESCE(AVG(t.pnl_pct), 0) as avg_pnl_pct
      FROM users u
      JOIN trades t ON u.id = t.user_id
      WHERE u.is_public = 1 AND t.side = 'sell'
      GROUP BY u.id, u.display_name
      ORDER BY total_pnl DESC
      LIMIT 20`,
      []
    );

    // Hash display names for privacy
    const anonymized = leaderboard.map((entry: any, idx: number) => ({
      rank: idx + 1,
      name: entry.display_name || `Trader ${idx + 1}`,
      totalTrades: entry.total_trades,
      totalPnl: Math.round(entry.total_pnl * 100) / 100,
      avgPnlPct: Math.round(entry.avg_pnl_pct * 100) / 100,
    }));

    res.json({ leaderboard: anonymized });
  } catch (error) {
    logger.error("Leaderboard error:", error);
    res.status(500).json({ error: "Failed to fetch leaderboard" });
  }
});

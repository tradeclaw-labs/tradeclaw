/**
 * TradeClaw Dashboard Backend
 * Express.js API server with WebSocket support.
 */

import dotenv from "dotenv";
dotenv.config({ path: "../../.env" });

import express from "express";
import cors from "cors";
import helmet from "helmet";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import rateLimit from "express-rate-limit";

import { initDatabase } from "./db";
import { authRouter } from "./routes/auth";
import { tradesRouter } from "./routes/trades";
import { agentsRouter } from "./routes/agents";
import { webhookRouter } from "./routes/webhook";
import { openclawService } from "./services/openclaw";
import { logger } from "./utils/logger";

const app = express();
const server = createServer(app);

// ─── Middleware ────────────────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:3000" }));
app.use(express.json({ limit: "1mb" }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/", limiter);

// ─── Routes ───────────────────────────────────────────────────
app.use("/api/auth", authRouter);
app.use("/api/trades", tradesRouter);
app.use("/api/agents", agentsRouter);
app.use("/api/webhook", webhookRouter);

// Health check — includes OpenClaw gateway status
app.get("/api/health", async (_req, res) => {
  const openclawHealth = await openclawService.checkHealth();

  res.json({
    status: "ok",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    openclaw: openclawHealth,
  });
});

// OpenClaw status endpoint
app.get("/api/openclaw/status", async (_req, res) => {
  const health = await openclawService.checkHealth();
  res.json(health);
});

// ─── WebSocket ────────────────────────────────────────────────
const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws) => {
  logger.info("WebSocket client connected");

  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      logger.debug("WS message:", msg);
    } catch {
      // ignore invalid JSON
    }
  });

  ws.on("close", () => {
    logger.info("WebSocket client disconnected");
  });
});

// Broadcast function for real-time updates
export function broadcast(event: string, data: any) {
  const message = JSON.stringify({ event, data, timestamp: Date.now() });
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
}

// ─── Start ────────────────────────────────────────────────────
async function start() {
  // Initialize database
  await initDatabase();

  // Check OpenClaw gateway connectivity
  const gatewayUrl = process.env.OPENCLAW_GATEWAY_URL || "http://localhost:18789";
  logger.info(`OpenClaw gateway: ${gatewayUrl}`);
  const ocHealth = await openclawService.checkHealth();
  if (ocHealth.connected) {
    logger.info(`OpenClaw gateway connected (model: ${ocHealth.model})`);
  } else {
    logger.warn(
      `OpenClaw gateway not reachable at ${gatewayUrl}. ` +
        `AI features disabled. Start it with: openclaw gateway`
    );
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    logger.warn(
      "ANTHROPIC_API_KEY not set — AI agent features require it. " +
        "Get one at https://console.anthropic.com/"
    );
  }

  const port = parseInt(process.env.PORT || "4000");
  server.listen(port, () => {
    logger.info(`🦀 TradeClaw Dashboard API running on port ${port}`);
    logger.info(`WebSocket server on ws://localhost:${port}/ws`);
  });
}

start().catch((error) => {
  logger.error("Failed to start server:", error);
  process.exit(1);
});

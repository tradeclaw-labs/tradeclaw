/**
 * TradeClaw Trading Engine
 * Main entry point — initializes clients, strategies, and the trading loop.
 */

import dotenv from "dotenv";
dotenv.config({ path: "../.env" });

import axios from "axios";
import { logger } from "./utils/logger";
import { loadConfig, getConfig } from "./utils/config";
import { SafetyManager } from "./utils/safety";
import { SolanaClient } from "./solana/client";
import { EthereumClient } from "./ethereum/client";
import { DipBuyStrategy } from "./strategies/dip_buy";
import { MomentumStrategy } from "./strategies/momentum";
import { CronJob } from "cron";

/**
 * Check connectivity to the OpenClaw gateway.
 */
async function checkOpenClawGateway(gatewayUrl: string): Promise<boolean> {
  try {
    const resp = await axios.get(`${gatewayUrl}/health`, { timeout: 5000 });
    logger.info(
      `OpenClaw gateway connected: ${gatewayUrl} (status: ${resp.status})`
    );
    return true;
  } catch {
    logger.warn(
      `OpenClaw gateway not reachable at ${gatewayUrl}. ` +
        `AI agents will not run. Start it with: openclaw gateway`
    );
    return false;
  }
}

async function main() {
  logger.info("🦀 TradeClaw Trading Engine starting...");

  const config = loadConfig();
  const safety = new SafetyManager(config);

  logger.info(`Mode: ${config.tradeMode}`);
  logger.info(`Max trade size: $${config.maxTradeSizeUsd}`);
  logger.info(`Max daily trades: ${config.maxDailyTrades}`);

  // Check OpenClaw gateway connectivity
  logger.info(`OpenClaw gateway: ${config.openclawGatewayUrl}`);
  logger.info(`OpenClaw model: ${config.openclawModel}`);
  const openclawAvailable = await checkOpenClawGateway(
    config.openclawGatewayUrl
  );
  if (!config.anthropicApiKey) {
    logger.warn(
      "ANTHROPIC_API_KEY not set — OpenClaw AI agents will not function. " +
        "Get a key at https://console.anthropic.com/"
    );
  }

  // Initialize blockchain clients
  const solanaClient = new SolanaClient(config);
  const ethereumClient = new EthereumClient(config);

  // Initialize strategies
  const dipBuy = new DipBuyStrategy(solanaClient, ethereumClient, safety, config);
  const momentum = new MomentumStrategy(solanaClient, ethereumClient, safety, config);

  // Log wallet addresses (no keys)
  try {
    const solAddr = solanaClient.getWalletAddress();
    logger.info(`Solana wallet: ${solAddr}`);
  } catch {
    logger.warn("No Solana wallet configured");
  }

  try {
    const ethAddr = ethereumClient.getWalletAddress();
    logger.info(`Ethereum wallet: ${ethAddr}`);
  } catch {
    logger.warn("No Ethereum wallet configured");
  }

  // Trading loop — runs every 5 minutes
  const tradingJob = new CronJob("*/5 * * * *", async () => {
    logger.info("--- Trading cycle start ---");

    try {
      // Check safety limits
      if (!safety.canTrade()) {
        logger.warn("Trading paused: safety limits reached");
        return;
      }

      // Run dip buy strategy on Solana
      await dipBuy.execute("solana", ["SOL", "JUP"]);

      // Run dip buy strategy on Ethereum
      await dipBuy.execute("ethereum", ["ETH", "LINK"]);

      // Run momentum strategy
      await momentum.execute("solana", ["SOL"]);

      logger.info("--- Trading cycle complete ---");
    } catch (error) {
      logger.error("Trading cycle error:", error);
    }
  });

  // Health check endpoint
  const http = await import("http");
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          mode: config.tradeMode,
          uptime: process.uptime(),
          trades_today: safety.getTradesToday(),
          openclaw_gateway: config.openclawGatewayUrl,
          openclaw_connected: openclawAvailable,
          openclaw_model: config.openclawModel,
        })
      );
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  const port = parseInt(process.env.ENGINE_PORT || "4001");
  server.listen(port, () => {
    logger.info(`Health check server on port ${port}`);
  });

  // Start trading
  tradingJob.start();
  logger.info("Trading engine running. Press Ctrl+C to stop.");

  // Graceful shutdown
  process.on("SIGINT", () => {
    logger.info("Shutting down...");
    tradingJob.stop();
    server.close();
    process.exit(0);
  });
}

main().catch((error) => {
  logger.error("Fatal error:", error);
  process.exit(1);
});

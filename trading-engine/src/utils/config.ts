/**
 * Configuration management for the trading engine.
 * All config comes from environment variables.
 */

export interface TradingConfig {
  tradeMode: "simulation" | "live";

  // OpenClaw
  openclawGatewayUrl: string;
  anthropicApiKey: string;
  openclawModel: string;

  // Solana
  solanaRpcUrl: string;
  solanaMainnetRpcUrl: string;
  solanaPrivateKey: string;

  // Ethereum
  ethereumRpcUrl: string;
  ethereumMainnetRpcUrl: string;
  ethereumPrivateKey: string;

  // APIs
  coingeckoApiKey: string;
  heliusApiKey: string;
  alchemyApiKey: string;

  // Safety
  maxTradeSizeUsd: number;
  maxDailyTrades: number;
  maxSlippageBps: number;
  requireConfirmation: boolean;

  // Dashboard
  dashboardApiUrl: string;
}

let _config: TradingConfig | null = null;

export function loadConfig(): TradingConfig {
  _config = {
    tradeMode: (process.env.TRADE_MODE as "simulation" | "live") || "simulation",

    // OpenClaw — gateway runs on port 18789 by default
    // Install: https://docs.openclaw.ai/start/getting-started
    // Start:   openclaw gateway
    openclawGatewayUrl:
      process.env.OPENCLAW_GATEWAY_URL || "http://localhost:18789",
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || "",
    openclawModel: process.env.OPENCLAW_MODEL || "claude-sonnet-4-20250514",

    solanaRpcUrl: process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com",
    solanaMainnetRpcUrl:
      process.env.SOLANA_MAINNET_RPC_URL || "https://api.mainnet-beta.solana.com",
    solanaPrivateKey: process.env.SOLANA_PRIVATE_KEY || "",

    ethereumRpcUrl:
      process.env.ETHEREUM_RPC_URL || "https://eth-sepolia.g.alchemy.com/v2/demo",
    ethereumMainnetRpcUrl: process.env.ETHEREUM_MAINNET_RPC_URL || "",
    ethereumPrivateKey: process.env.ETHEREUM_PRIVATE_KEY || "",

    coingeckoApiKey: process.env.COINGECKO_API_KEY || "",
    heliusApiKey: process.env.HELIUS_API_KEY || "",
    alchemyApiKey: process.env.ALCHEMY_API_KEY || "",

    maxTradeSizeUsd: parseFloat(process.env.MAX_TRADE_SIZE_USD || "50"),
    maxDailyTrades: parseInt(process.env.MAX_DAILY_TRADES || "10"),
    maxSlippageBps: parseInt(process.env.MAX_SLIPPAGE_BPS || "100"),
    requireConfirmation: process.env.REQUIRE_CONFIRMATION !== "false",

    dashboardApiUrl: process.env.DASHBOARD_API_URL || "http://localhost:4000/api",
  };

  return _config;
}

export function getConfig(): TradingConfig {
  if (!_config) {
    return loadConfig();
  }
  return _config;
}

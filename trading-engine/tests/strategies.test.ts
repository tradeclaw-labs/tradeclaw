/**
 * Strategy Tests
 */

import { SafetyManager } from "../src/utils/safety";
import { loadConfig } from "../src/utils/config";

describe("SafetyManager", () => {
  let safety: SafetyManager;

  beforeEach(() => {
    process.env.MAX_TRADE_SIZE_USD = "50";
    process.env.MAX_DAILY_TRADES = "10";
    process.env.MAX_SLIPPAGE_BPS = "100";
    process.env.TRADE_MODE = "simulation";

    const config = loadConfig();
    safety = new SafetyManager(config);
  });

  test("should allow trading initially", () => {
    expect(safety.canTrade()).toBe(true);
  });

  test("should validate trade within limits", () => {
    const result = safety.validateTrade(25, 50);
    expect(result.valid).toBe(true);
  });

  test("should reject trade exceeding max size", () => {
    const result = safety.validateTrade(100, 50);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("exceeds max");
  });

  test("should reject trade exceeding slippage", () => {
    const result = safety.validateTrade(10, 200);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("Slippage");
  });

  test("should reject zero amount", () => {
    const result = safety.validateTrade(0, 50);
    expect(result.valid).toBe(false);
  });

  test("should track trades today", () => {
    expect(safety.getTradesToday()).toBe(0);
    safety.recordTrade("solana", "SOL/USDC", 10, 5);
    expect(safety.getTradesToday()).toBe(1);
  });

  test("should report correct status", () => {
    const status = safety.getStatus();
    expect(status.trades_today).toBe(0);
    expect(status.can_trade).toBe(true);
    expect(status.consecutive_losses).toBe(0);
  });
});

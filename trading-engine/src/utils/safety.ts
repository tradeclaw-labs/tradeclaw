/**
 * Safety Manager
 * Enforces trading limits, circuit breakers, and risk management.
 */

import { TradingConfig } from "./config";
import { logger } from "./logger";

interface TradeRecord {
  timestamp: number;
  chain: string;
  pair: string;
  amountUsd: number;
  pnlPct: number;
}

export class SafetyManager {
  private config: TradingConfig;
  private tradesToday: TradeRecord[] = [];
  private consecutiveLosses: number = 0;
  private dailyPnlPct: number = 0;
  private lastTradeTime: number = 0;
  private readonly coolDownMs: number = 60_000; // 1 minute between trades

  constructor(config: TradingConfig) {
    this.config = config;
    // Reset daily counts at midnight
    this.scheduleDailyReset();
  }

  /**
   * Check if trading is allowed based on all safety rules.
   */
  canTrade(): boolean {
    // Check daily trade limit
    if (this.tradesToday.length >= this.config.maxDailyTrades) {
      logger.warn(
        `Daily trade limit reached: ${this.tradesToday.length}/${this.config.maxDailyTrades}`
      );
      return false;
    }

    // Check consecutive losses circuit breaker
    if (this.consecutiveLosses >= 3) {
      logger.warn(
        `Circuit breaker: ${this.consecutiveLosses} consecutive losses`
      );
      return false;
    }

    // Check daily loss limit
    if (this.dailyPnlPct <= -5) {
      logger.warn(`Daily loss limit: ${this.dailyPnlPct.toFixed(2)}%`);
      return false;
    }

    // Check cooldown
    const elapsed = Date.now() - this.lastTradeTime;
    if (elapsed < this.coolDownMs) {
      logger.info(
        `Cooldown: ${((this.coolDownMs - elapsed) / 1000).toFixed(0)}s remaining`
      );
      return false;
    }

    return true;
  }

  /**
   * Validate a specific trade before execution.
   */
  validateTrade(amountUsd: number, slippageBps: number): {
    valid: boolean;
    reason?: string;
  } {
    if (amountUsd > this.config.maxTradeSizeUsd) {
      return {
        valid: false,
        reason: `Amount $${amountUsd} exceeds max $${this.config.maxTradeSizeUsd}`,
      };
    }

    if (slippageBps > this.config.maxSlippageBps) {
      return {
        valid: false,
        reason: `Slippage ${slippageBps}bps exceeds max ${this.config.maxSlippageBps}bps`,
      };
    }

    if (amountUsd <= 0) {
      return { valid: false, reason: "Invalid trade amount" };
    }

    return { valid: true };
  }

  /**
   * Record a completed trade.
   */
  recordTrade(
    chain: string,
    pair: string,
    amountUsd: number,
    pnlPct: number
  ): void {
    const record: TradeRecord = {
      timestamp: Date.now(),
      chain,
      pair,
      amountUsd,
      pnlPct,
    };

    this.tradesToday.push(record);
    this.lastTradeTime = Date.now();
    this.dailyPnlPct += pnlPct;

    if (pnlPct < 0) {
      this.consecutiveLosses++;
    } else {
      this.consecutiveLosses = 0;
    }

    logger.info(
      `Trade recorded: ${chain} ${pair} $${amountUsd} PnL:${pnlPct.toFixed(2)}% ` +
        `(daily: ${this.tradesToday.length}/${this.config.maxDailyTrades}, ` +
        `daily PnL: ${this.dailyPnlPct.toFixed(2)}%)`
    );
  }

  /**
   * Get today's trade count.
   */
  getTradesToday(): number {
    return this.tradesToday.length;
  }

  /**
   * Get safety status summary.
   */
  getStatus(): Record<string, any> {
    return {
      trades_today: this.tradesToday.length,
      max_daily_trades: this.config.maxDailyTrades,
      consecutive_losses: this.consecutiveLosses,
      daily_pnl_pct: this.dailyPnlPct,
      can_trade: this.canTrade(),
      cooldown_remaining_ms: Math.max(
        0,
        this.coolDownMs - (Date.now() - this.lastTradeTime)
      ),
    };
  }

  private scheduleDailyReset(): void {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const msUntilMidnight = midnight.getTime() - now.getTime();

    setTimeout(() => {
      this.tradesToday = [];
      this.consecutiveLosses = 0;
      this.dailyPnlPct = 0;
      logger.info("Daily safety counters reset");
      this.scheduleDailyReset();
    }, msUntilMidnight);
  }
}

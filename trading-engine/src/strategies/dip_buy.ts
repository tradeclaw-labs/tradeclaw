/**
 * Dip Buy Strategy
 * Buys tokens when price dips by a configured percentage,
 * sells at profit target or stop loss.
 */

import axios from "axios";
import { SolanaClient } from "../solana/client";
import { EthereumClient } from "../ethereum/client";
import { executeSwap as jupiterSwap } from "../solana/jupiter";
import { executeSwap as uniswapSwap } from "../ethereum/uniswap";
import { SafetyManager } from "../utils/safety";
import { TradingConfig } from "../utils/config";
import { logger } from "../utils/logger";

interface Position {
  token: string;
  chain: string;
  entryPrice: number;
  amount: number;
  amountUsd: number;
  timestamp: number;
}

export class DipBuyStrategy {
  private solana: SolanaClient;
  private ethereum: EthereumClient;
  private safety: SafetyManager;
  private config: TradingConfig;
  private positions: Map<string, Position> = new Map();

  // Strategy parameters
  private buyDipPct: number = 5;
  private profitTargetPct: number = 10;
  private stopLossPct: number = 3;
  private tradeSizeUsd: number = 10;
  private priceHistory: Map<string, number[]> = new Map();

  constructor(
    solana: SolanaClient,
    ethereum: EthereumClient,
    safety: SafetyManager,
    config: TradingConfig
  ) {
    this.solana = solana;
    this.ethereum = ethereum;
    this.safety = safety;
    this.config = config;
    this.tradeSizeUsd = Math.min(10, config.maxTradeSizeUsd);
  }

  /**
   * Execute the dip buy strategy for given tokens on a chain.
   */
  async execute(chain: "solana" | "ethereum", tokens: string[]): Promise<void> {
    for (const token of tokens) {
      try {
        await this.processToken(chain, token);
      } catch (error) {
        logger.error(`DipBuy error for ${token} on ${chain}:`, error);
      }
    }
  }

  private async processToken(chain: string, token: string): Promise<void> {
    // Fetch current price
    const price = await this.fetchPrice(token);
    if (!price) return;

    // Update price history
    const key = `${chain}:${token}`;
    const history = this.priceHistory.get(key) || [];
    history.push(price);
    if (history.length > 100) history.shift();
    this.priceHistory.set(key, history);

    // Need at least 5 data points
    if (history.length < 5) {
      logger.info(`${token}: Collecting price data (${history.length}/5)...`);
      return;
    }

    // Check if we have an open position
    const position = this.positions.get(key);
    if (position) {
      await this.checkExit(chain, token, price, position);
    } else {
      await this.checkEntry(chain, token, price, history);
    }
  }

  private async checkEntry(
    chain: string,
    token: string,
    currentPrice: number,
    history: number[]
  ): Promise<void> {
    // Calculate recent high
    const recentHigh = Math.max(...history.slice(-20));
    const dipPct = ((recentHigh - currentPrice) / recentHigh) * 100;

    if (dipPct >= this.buyDipPct) {
      logger.info(
        `${token}: Price dipped ${dipPct.toFixed(1)}% from recent high ` +
          `($${recentHigh.toFixed(4)} → $${currentPrice.toFixed(4)}). BUY signal!`
      );

      if (!this.safety.canTrade()) {
        logger.warn("Safety limits prevent trade");
        return;
      }

      const validation = this.safety.validateTrade(this.tradeSizeUsd, 50);
      if (!validation.valid) {
        logger.warn(`Trade validation failed: ${validation.reason}`);
        return;
      }

      // Calculate amount
      const amount = this.tradeSizeUsd / currentPrice;
      const simulateOnly = this.config.tradeMode !== "live";

      let result;
      if (chain === "solana") {
        result = await jupiterSwap(
          this.solana, "USDC", token, this.tradeSizeUsd, 50, simulateOnly
        );
      } else {
        result = await uniswapSwap(
          this.ethereum, "USDC", token, this.tradeSizeUsd, 50, simulateOnly
        );
      }

      if (result.success) {
        const key = `${chain}:${token}`;
        this.positions.set(key, {
          token,
          chain,
          entryPrice: currentPrice,
          amount,
          amountUsd: this.tradeSizeUsd,
          timestamp: Date.now(),
        });

        this.safety.recordTrade(chain, `USDC/${token}`, this.tradeSizeUsd, 0);
        logger.info(`Position opened: ${amount.toFixed(6)} ${token} @ $${currentPrice.toFixed(4)}`);

        // Report to dashboard
        await this.reportTrade("buy", chain, token, amount, currentPrice, result);
      } else {
        logger.error(`Trade failed: ${result.error}`);
      }
    } else {
      logger.debug(
        `${token}: Dip ${dipPct.toFixed(1)}% < threshold ${this.buyDipPct}%. Holding.`
      );
    }
  }

  private async checkExit(
    chain: string,
    token: string,
    currentPrice: number,
    position: Position
  ): Promise<void> {
    const pnlPct =
      ((currentPrice - position.entryPrice) / position.entryPrice) * 100;

    // Take profit
    if (pnlPct >= this.profitTargetPct) {
      logger.info(
        `${token}: Take profit! PnL: ${pnlPct.toFixed(2)}% ` +
          `(entry: $${position.entryPrice.toFixed(4)}, now: $${currentPrice.toFixed(4)})`
      );
      await this.closePosition(chain, token, position, pnlPct, "take_profit");
      return;
    }

    // Stop loss
    if (pnlPct <= -this.stopLossPct) {
      logger.warn(
        `${token}: Stop loss! PnL: ${pnlPct.toFixed(2)}% ` +
          `(entry: $${position.entryPrice.toFixed(4)}, now: $${currentPrice.toFixed(4)})`
      );
      await this.closePosition(chain, token, position, pnlPct, "stop_loss");
      return;
    }

    logger.info(`${token}: Position open, PnL: ${pnlPct.toFixed(2)}%`);
  }

  private async closePosition(
    chain: string,
    token: string,
    position: Position,
    pnlPct: number,
    reason: string
  ): Promise<void> {
    const simulateOnly = this.config.tradeMode !== "live";

    let result;
    if (chain === "solana") {
      result = await jupiterSwap(
        this.solana, token, "USDC", position.amount, 50, simulateOnly
      );
    } else {
      result = await uniswapSwap(
        this.ethereum, token, "USDC", position.amount, 50, simulateOnly
      );
    }

    if (result.success) {
      const key = `${chain}:${token}`;
      this.positions.delete(key);
      this.safety.recordTrade(
        chain, `${token}/USDC`, position.amountUsd, pnlPct
      );
      logger.info(`Position closed (${reason}): PnL ${pnlPct.toFixed(2)}%`);

      await this.reportTrade(
        "sell", chain, token, position.amount,
        position.entryPrice * (1 + pnlPct / 100), result
      );
    }
  }

  private async fetchPrice(token: string): Promise<number | null> {
    const coingeckoIds: Record<string, string> = {
      SOL: "solana",
      ETH: "ethereum",
      JUP: "jupiter-exchange-solana",
      LINK: "chainlink",
      UNI: "uniswap",
      BONK: "bonk",
    };

    const id = coingeckoIds[token.toUpperCase()];
    if (!id) return null;

    try {
      const { data } = await axios.get(
        `https://api.coingecko.com/api/v3/simple/price`,
        {
          params: { ids: id, vs_currencies: "usd" },
          timeout: 10000,
        }
      );
      return data[id]?.usd || null;
    } catch (error) {
      logger.error(`Price fetch failed for ${token}`);
      return null;
    }
  }

  private async reportTrade(
    side: string,
    chain: string,
    token: string,
    amount: number,
    price: number,
    result: any
  ): Promise<void> {
    try {
      await axios.post(`${this.config.dashboardApiUrl}/webhook/trade`, {
        side,
        chain,
        token,
        amount,
        price,
        mode: this.config.tradeMode,
        strategy: "dip_buy",
        result,
        timestamp: new Date().toISOString(),
      }, { timeout: 5000 });
    } catch {
      // Dashboard reporting is non-critical
    }
  }
}

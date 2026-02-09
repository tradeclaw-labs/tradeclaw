/**
 * Momentum Strategy
 * Follows price momentum — buys on upward breakouts,
 * exits on momentum reversal.
 */

import axios from "axios";
import { SolanaClient } from "../solana/client";
import { EthereumClient } from "../ethereum/client";
import { executeSwap as jupiterSwap } from "../solana/jupiter";
import { executeSwap as uniswapSwap } from "../ethereum/uniswap";
import { SafetyManager } from "../utils/safety";
import { TradingConfig } from "../utils/config";
import { logger } from "../utils/logger";

interface MomentumState {
  token: string;
  prices: number[];
  inPosition: boolean;
  entryPrice: number;
  amount: number;
}

export class MomentumStrategy {
  private solana: SolanaClient;
  private ethereum: EthereumClient;
  private safety: SafetyManager;
  private config: TradingConfig;
  private states: Map<string, MomentumState> = new Map();

  // Strategy parameters
  private lookback: number = 20;
  private breakoutMultiplier: number = 1.02; // 2% above moving average
  private trailStopPct: number = 5;
  private tradeSizeUsd: number = 10;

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

  async execute(chain: "solana" | "ethereum", tokens: string[]): Promise<void> {
    for (const token of tokens) {
      try {
        await this.processToken(chain, token);
      } catch (error) {
        logger.error(`Momentum error for ${token}:`, error);
      }
    }
  }

  private async processToken(chain: string, token: string): Promise<void> {
    const price = await this.fetchPrice(token);
    if (!price) return;

    const key = `${chain}:${token}`;
    let state = this.states.get(key);
    if (!state) {
      state = {
        token,
        prices: [],
        inPosition: false,
        entryPrice: 0,
        amount: 0,
      };
      this.states.set(key, state);
    }

    state.prices.push(price);
    if (state.prices.length > 100) state.prices.shift();

    if (state.prices.length < this.lookback) {
      logger.info(
        `Momentum ${token}: Collecting data (${state.prices.length}/${this.lookback})...`
      );
      return;
    }

    // Calculate moving average
    const recent = state.prices.slice(-this.lookback);
    const sma = recent.reduce((a, b) => a + b, 0) / recent.length;

    // Calculate momentum (rate of change)
    const roc =
      ((price - state.prices[state.prices.length - this.lookback]) /
        state.prices[state.prices.length - this.lookback]) *
      100;

    if (state.inPosition) {
      // Check exit: trailing stop or momentum reversal
      const pnlPct = ((price - state.entryPrice) / state.entryPrice) * 100;

      if (pnlPct <= -this.trailStopPct || roc < -2) {
        logger.info(
          `Momentum ${token}: EXIT (PnL: ${pnlPct.toFixed(2)}%, ROC: ${roc.toFixed(2)}%)`
        );

        const simulateOnly = this.config.tradeMode !== "live";
        if (chain === "solana") {
          await jupiterSwap(this.solana, token, "USDC", state.amount, 50, simulateOnly);
        } else {
          await uniswapSwap(this.ethereum, token, "USDC", state.amount, 50, simulateOnly);
        }

        this.safety.recordTrade(chain, `${token}/USDC`, this.tradeSizeUsd, pnlPct);
        state.inPosition = false;
        state.entryPrice = 0;
        state.amount = 0;
      } else {
        logger.info(
          `Momentum ${token}: HOLD (PnL: ${pnlPct.toFixed(2)}%, ROC: ${roc.toFixed(2)}%)`
        );
      }
    } else {
      // Check entry: price breaking above SMA with positive momentum
      if (price > sma * this.breakoutMultiplier && roc > 2) {
        if (!this.safety.canTrade()) return;

        const validation = this.safety.validateTrade(this.tradeSizeUsd, 50);
        if (!validation.valid) return;

        logger.info(
          `Momentum ${token}: BUY (price: $${price.toFixed(4)} > SMA: $${sma.toFixed(4)}, ROC: ${roc.toFixed(2)}%)`
        );

        const amount = this.tradeSizeUsd / price;
        const simulateOnly = this.config.tradeMode !== "live";

        let result;
        if (chain === "solana") {
          result = await jupiterSwap(this.solana, "USDC", token, this.tradeSizeUsd, 50, simulateOnly);
        } else {
          result = await uniswapSwap(this.ethereum, "USDC", token, this.tradeSizeUsd, 50, simulateOnly);
        }

        if (result.success) {
          state.inPosition = true;
          state.entryPrice = price;
          state.amount = amount;
          this.safety.recordTrade(chain, `USDC/${token}`, this.tradeSizeUsd, 0);
        }
      } else {
        logger.debug(
          `Momentum ${token}: WAIT (price: $${price.toFixed(4)}, SMA: $${sma.toFixed(4)}, ROC: ${roc.toFixed(2)}%)`
        );
      }
    }
  }

  private async fetchPrice(token: string): Promise<number | null> {
    const coingeckoIds: Record<string, string> = {
      SOL: "solana", ETH: "ethereum", JUP: "jupiter-exchange-solana",
      LINK: "chainlink", UNI: "uniswap",
    };
    const id = coingeckoIds[token.toUpperCase()];
    if (!id) return null;

    try {
      const { data } = await axios.get(
        "https://api.coingecko.com/api/v3/simple/price",
        { params: { ids: id, vs_currencies: "usd" }, timeout: 10000 }
      );
      return data[id]?.usd || null;
    } catch {
      return null;
    }
  }
}

/**
 * Backtesting Engine
 * Tests trading strategies against historical price data.
 */

import axios from "axios";
import { logger } from "../utils/logger";

interface BacktestConfig {
  strategy: "dip_buy" | "momentum";
  token: string;
  startDate: string;
  endDate: string;
  initialBalanceUsd: number;
  tradeSizeUsd: number;
  buyDipPct?: number;
  profitTargetPct?: number;
  stopLossPct?: number;
}

interface BacktestTrade {
  type: "buy" | "sell";
  price: number;
  amount: number;
  amountUsd: number;
  timestamp: string;
  pnlPct?: number;
  reason?: string;
}

interface BacktestResult {
  strategy: string;
  token: string;
  period: string;
  initialBalance: number;
  finalBalance: number;
  totalReturn: number;
  totalReturnPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  maxDrawdown: number;
  sharpeRatio: number;
  trades: BacktestTrade[];
}

/**
 * Run a backtest with historical data from CoinGecko.
 */
export async function runBacktest(
  config: BacktestConfig
): Promise<BacktestResult> {
  logger.info(
    `Backtesting ${config.strategy} on ${config.token} ` +
      `(${config.startDate} to ${config.endDate})`
  );

  // Fetch historical data
  const prices = await fetchHistoricalPrices(
    config.token,
    config.startDate,
    config.endDate
  );

  if (prices.length < 20) {
    throw new Error(`Insufficient price data: ${prices.length} points`);
  }

  // Run strategy simulation
  let result: BacktestResult;
  if (config.strategy === "dip_buy") {
    result = simulateDipBuy(config, prices);
  } else {
    result = simulateMomentum(config, prices);
  }

  logger.info(
    `Backtest complete: ${result.totalReturnPct.toFixed(2)}% return, ` +
      `${result.totalTrades} trades, ${(result.winRate * 100).toFixed(1)}% win rate`
  );

  return result;
}

async function fetchHistoricalPrices(
  token: string,
  startDate: string,
  endDate: string
): Promise<Array<{ timestamp: number; price: number }>> {
  const coingeckoIds: Record<string, string> = {
    SOL: "solana",
    ETH: "ethereum",
    BTC: "bitcoin",
    LINK: "chainlink",
    UNI: "uniswap",
  };

  const id = coingeckoIds[token.toUpperCase()] || token.toLowerCase();
  const startTs = Math.floor(new Date(startDate).getTime() / 1000);
  const endTs = Math.floor(new Date(endDate).getTime() / 1000);

  const { data } = await axios.get(
    `https://api.coingecko.com/api/v3/coins/${id}/market_chart/range`,
    {
      params: {
        vs_currency: "usd",
        from: startTs,
        to: endTs,
      },
      timeout: 30000,
    }
  );

  return (data.prices || []).map(([ts, price]: [number, number]) => ({
    timestamp: ts,
    price,
  }));
}

function simulateDipBuy(
  config: BacktestConfig,
  prices: Array<{ timestamp: number; price: number }>
): BacktestResult {
  const buyDipPct = config.buyDipPct || 5;
  const profitTarget = config.profitTargetPct || 10;
  const stopLoss = config.stopLossPct || 3;

  let balance = config.initialBalanceUsd;
  let position: { price: number; amount: number } | null = null;
  const trades: BacktestTrade[] = [];
  let maxBalance = balance;
  let maxDrawdown = 0;
  const returns: number[] = [];

  for (let i = 20; i < prices.length; i++) {
    const current = prices[i];
    const recentHigh = Math.max(...prices.slice(i - 20, i).map((p) => p.price));

    if (!position) {
      // Check for dip
      const dipPct = ((recentHigh - current.price) / recentHigh) * 100;
      if (dipPct >= buyDipPct && balance >= config.tradeSizeUsd) {
        const amount = config.tradeSizeUsd / current.price;
        balance -= config.tradeSizeUsd;
        position = { price: current.price, amount };
        trades.push({
          type: "buy",
          price: current.price,
          amount,
          amountUsd: config.tradeSizeUsd,
          timestamp: new Date(current.timestamp).toISOString(),
          reason: `Dip: ${dipPct.toFixed(1)}%`,
        });
      }
    } else {
      // Check exit
      const pnlPct =
        ((current.price - position.price) / position.price) * 100;

      if (pnlPct >= profitTarget || pnlPct <= -stopLoss) {
        const sellValue = position.amount * current.price;
        balance += sellValue;
        returns.push(pnlPct);
        trades.push({
          type: "sell",
          price: current.price,
          amount: position.amount,
          amountUsd: sellValue,
          timestamp: new Date(current.timestamp).toISOString(),
          pnlPct,
          reason: pnlPct >= profitTarget ? "Take profit" : "Stop loss",
        });
        position = null;
      }
    }

    // Track drawdown
    const equity = balance + (position ? position.amount * current.price : 0);
    maxBalance = Math.max(maxBalance, equity);
    const drawdown = ((maxBalance - equity) / maxBalance) * 100;
    maxDrawdown = Math.max(maxDrawdown, drawdown);
  }

  // Close any open position at final price
  if (position) {
    const finalPrice = prices[prices.length - 1].price;
    balance += position.amount * finalPrice;
  }

  const winningTrades = returns.filter((r) => r > 0).length;
  const losingTrades = returns.filter((r) => r <= 0).length;
  const avgReturn = returns.length > 0
    ? returns.reduce((a, b) => a + b, 0) / returns.length
    : 0;
  const stdDev = returns.length > 1
    ? Math.sqrt(
        returns.reduce((sum, r) => sum + (r - avgReturn) ** 2, 0) /
          (returns.length - 1)
      )
    : 1;

  return {
    strategy: "dip_buy",
    token: config.token,
    period: `${config.startDate} to ${config.endDate}`,
    initialBalance: config.initialBalanceUsd,
    finalBalance: Math.round(balance * 100) / 100,
    totalReturn: Math.round((balance - config.initialBalanceUsd) * 100) / 100,
    totalReturnPct:
      Math.round(
        ((balance - config.initialBalanceUsd) / config.initialBalanceUsd) *
          10000
      ) / 100,
    totalTrades: trades.length,
    winningTrades,
    losingTrades,
    winRate: returns.length > 0 ? winningTrades / returns.length : 0,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    sharpeRatio: stdDev > 0 ? Math.round((avgReturn / stdDev) * 100) / 100 : 0,
    trades,
  };
}

function simulateMomentum(
  config: BacktestConfig,
  prices: Array<{ timestamp: number; price: number }>
): BacktestResult {
  // Simplified momentum backtest
  const lookback = 20;
  let balance = config.initialBalanceUsd;
  let position: { price: number; amount: number } | null = null;
  const trades: BacktestTrade[] = [];
  const returns: number[] = [];
  let maxBalance = balance;
  let maxDrawdown = 0;

  for (let i = lookback; i < prices.length; i++) {
    const current = prices[i].price;
    const pastPrice = prices[i - lookback].price;
    const sma =
      prices
        .slice(i - lookback, i)
        .reduce((sum, p) => sum + p.price, 0) / lookback;
    const roc = ((current - pastPrice) / pastPrice) * 100;

    if (!position) {
      if (current > sma * 1.02 && roc > 2 && balance >= config.tradeSizeUsd) {
        const amount = config.tradeSizeUsd / current;
        balance -= config.tradeSizeUsd;
        position = { price: current, amount };
        trades.push({
          type: "buy",
          price: current,
          amount,
          amountUsd: config.tradeSizeUsd,
          timestamp: new Date(prices[i].timestamp).toISOString(),
          reason: `Momentum: ROC ${roc.toFixed(1)}%`,
        });
      }
    } else {
      const pnlPct = ((current - position.price) / position.price) * 100;
      if (pnlPct <= -5 || roc < -2) {
        const sellValue = position.amount * current;
        balance += sellValue;
        returns.push(pnlPct);
        trades.push({
          type: "sell",
          price: current,
          amount: position.amount,
          amountUsd: sellValue,
          timestamp: new Date(prices[i].timestamp).toISOString(),
          pnlPct,
          reason: roc < -2 ? "Momentum reversal" : "Trailing stop",
        });
        position = null;
      }
    }

    const equity = balance + (position ? position.amount * current : 0);
    maxBalance = Math.max(maxBalance, equity);
    maxDrawdown = Math.max(maxDrawdown, ((maxBalance - equity) / maxBalance) * 100);
  }

  if (position) {
    balance += position.amount * prices[prices.length - 1].price;
  }

  const winningTrades = returns.filter((r) => r > 0).length;

  return {
    strategy: "momentum",
    token: config.token,
    period: `${config.startDate} to ${config.endDate}`,
    initialBalance: config.initialBalanceUsd,
    finalBalance: Math.round(balance * 100) / 100,
    totalReturn: Math.round((balance - config.initialBalanceUsd) * 100) / 100,
    totalReturnPct:
      Math.round(
        ((balance - config.initialBalanceUsd) / config.initialBalanceUsd) * 10000
      ) / 100,
    totalTrades: trades.length,
    winningTrades,
    losingTrades: returns.length - winningTrades,
    winRate: returns.length > 0 ? winningTrades / returns.length : 0,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    sharpeRatio: 0,
    trades,
  };
}

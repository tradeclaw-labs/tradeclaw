#!/usr/bin/env python3
"""
TradeClaw Backtesting Script
Tests trading strategies against historical price data.

Usage:
  python backtest.py --strategy dip_buy --token SOL --start 2025-01-01 --end 2025-12-31
  python backtest.py --strategy momentum --token ETH --initial-balance 1000
"""

import argparse
import json
import os
import sys
from datetime import datetime

import requests

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))


COINGECKO_IDS = {
    "SOL": "solana",
    "ETH": "ethereum",
    "BTC": "bitcoin",
    "LINK": "chainlink",
    "UNI": "uniswap",
    "JUP": "jupiter-exchange-solana",
}


def fetch_historical_prices(token: str, start: str, end: str) -> list[dict]:
    """Fetch historical prices from CoinGecko."""
    cg_id = COINGECKO_IDS.get(token.upper(), token.lower())
    start_ts = int(datetime.strptime(start, "%Y-%m-%d").timestamp())
    end_ts = int(datetime.strptime(end, "%Y-%m-%d").timestamp())

    print(f"Fetching {token} price history ({start} to {end})...")
    resp = requests.get(
        f"https://api.coingecko.com/api/v3/coins/{cg_id}/market_chart/range",
        params={"vs_currency": "usd", "from": start_ts, "to": end_ts},
        timeout=30,
    )
    resp.raise_for_status()
    data = resp.json()
    prices = [{"timestamp": p[0], "price": p[1]} for p in data.get("prices", [])]
    print(f"Got {len(prices)} data points")
    return prices


def backtest_dip_buy(
    prices: list[dict],
    initial_balance: float,
    trade_size: float,
    buy_dip_pct: float = 5,
    profit_target_pct: float = 10,
    stop_loss_pct: float = 3,
):
    """Simulate dip buy strategy."""
    balance = initial_balance
    position = None
    trades = []
    max_balance = balance
    max_drawdown = 0

    for i in range(20, len(prices)):
        current = prices[i]["price"]
        recent_high = max(p["price"] for p in prices[i - 20 : i])

        if not position:
            dip = ((recent_high - current) / recent_high) * 100
            if dip >= buy_dip_pct and balance >= trade_size:
                amount = trade_size / current
                balance -= trade_size
                position = {"price": current, "amount": amount}
                trades.append({
                    "type": "BUY",
                    "price": current,
                    "amount": amount,
                    "usd": trade_size,
                    "reason": f"Dip: {dip:.1f}%",
                    "date": datetime.fromtimestamp(prices[i]["timestamp"] / 1000).strftime("%Y-%m-%d"),
                })
        else:
            pnl = ((current - position["price"]) / position["price"]) * 100
            if pnl >= profit_target_pct or pnl <= -stop_loss_pct:
                sell_value = position["amount"] * current
                balance += sell_value
                trades.append({
                    "type": "SELL",
                    "price": current,
                    "amount": position["amount"],
                    "usd": sell_value,
                    "pnl_pct": round(pnl, 2),
                    "reason": "Take Profit" if pnl > 0 else "Stop Loss",
                    "date": datetime.fromtimestamp(prices[i]["timestamp"] / 1000).strftime("%Y-%m-%d"),
                })
                position = None

        equity = balance + (position["amount"] * current if position else 0)
        max_balance = max(max_balance, equity)
        dd = ((max_balance - equity) / max_balance) * 100
        max_drawdown = max(max_drawdown, dd)

    # Close any open position
    if position:
        final_price = prices[-1]["price"]
        balance += position["amount"] * final_price

    return {
        "initial_balance": initial_balance,
        "final_balance": round(balance, 2),
        "total_return": round(balance - initial_balance, 2),
        "total_return_pct": round((balance - initial_balance) / initial_balance * 100, 2),
        "total_trades": len(trades),
        "winning_trades": len([t for t in trades if t.get("pnl_pct", 0) > 0]),
        "losing_trades": len([t for t in trades if t.get("pnl_pct", 0) <= 0 and t["type"] == "SELL"]),
        "max_drawdown_pct": round(max_drawdown, 2),
        "trades": trades,
    }


def backtest_momentum(
    prices: list[dict],
    initial_balance: float,
    trade_size: float,
    lookback: int = 20,
    trail_stop_pct: float = 5,
):
    """Simulate momentum strategy."""
    balance = initial_balance
    position = None
    trades = []
    max_balance = balance
    max_drawdown = 0

    for i in range(lookback, len(prices)):
        current = prices[i]["price"]
        past = prices[i - lookback]["price"]
        sma = sum(p["price"] for p in prices[i - lookback : i]) / lookback
        roc = ((current - past) / past) * 100

        if not position:
            if current > sma * 1.02 and roc > 2 and balance >= trade_size:
                amount = trade_size / current
                balance -= trade_size
                position = {"price": current, "amount": amount}
                trades.append({
                    "type": "BUY",
                    "price": current,
                    "amount": amount,
                    "usd": trade_size,
                    "reason": f"Momentum: ROC {roc:.1f}%",
                    "date": datetime.fromtimestamp(prices[i]["timestamp"] / 1000).strftime("%Y-%m-%d"),
                })
        else:
            pnl = ((current - position["price"]) / position["price"]) * 100
            if pnl <= -trail_stop_pct or roc < -2:
                sell_value = position["amount"] * current
                balance += sell_value
                trades.append({
                    "type": "SELL",
                    "price": current,
                    "amount": position["amount"],
                    "usd": sell_value,
                    "pnl_pct": round(pnl, 2),
                    "reason": "Trailing stop" if pnl <= -trail_stop_pct else "Momentum reversal",
                    "date": datetime.fromtimestamp(prices[i]["timestamp"] / 1000).strftime("%Y-%m-%d"),
                })
                position = None

        equity = balance + (position["amount"] * current if position else 0)
        max_balance = max(max_balance, equity)
        dd = ((max_balance - equity) / max_balance) * 100
        max_drawdown = max(max_drawdown, dd)

    if position:
        balance += position["amount"] * prices[-1]["price"]

    return {
        "initial_balance": initial_balance,
        "final_balance": round(balance, 2),
        "total_return": round(balance - initial_balance, 2),
        "total_return_pct": round((balance - initial_balance) / initial_balance * 100, 2),
        "total_trades": len(trades),
        "winning_trades": len([t for t in trades if t.get("pnl_pct", 0) > 0]),
        "losing_trades": len([t for t in trades if t.get("pnl_pct", 0) <= 0 and t["type"] == "SELL"]),
        "max_drawdown_pct": round(max_drawdown, 2),
        "trades": trades,
    }


def main():
    parser = argparse.ArgumentParser(description="TradeClaw Backtesting")
    parser.add_argument("--strategy", choices=["dip_buy", "momentum"], default="dip_buy")
    parser.add_argument("--token", default="SOL")
    parser.add_argument("--start", default="2025-01-01")
    parser.add_argument("--end", default="2025-12-31")
    parser.add_argument("--initial-balance", type=float, default=1000)
    parser.add_argument("--trade-size", type=float, default=50)
    parser.add_argument("--output", default=None, help="Save results to JSON file")

    args = parser.parse_args()

    print("=" * 60)
    print("🦀 TradeClaw Backtester")
    print("=" * 60)
    print(f"Strategy: {args.strategy}")
    print(f"Token: {args.token}")
    print(f"Period: {args.start} to {args.end}")
    print(f"Initial Balance: ${args.initial_balance}")
    print(f"Trade Size: ${args.trade_size}")
    print()

    prices = fetch_historical_prices(args.token, args.start, args.end)

    if len(prices) < 30:
        print("ERROR: Insufficient price data for backtesting")
        sys.exit(1)

    if args.strategy == "dip_buy":
        result = backtest_dip_buy(prices, args.initial_balance, args.trade_size)
    else:
        result = backtest_momentum(prices, args.initial_balance, args.trade_size)

    print()
    print("─── Results ───")
    print(f"  Final Balance:    ${result['final_balance']}")
    print(f"  Total Return:     ${result['total_return']} ({result['total_return_pct']}%)")
    print(f"  Total Trades:     {result['total_trades']}")
    print(f"  Winning Trades:   {result['winning_trades']}")
    print(f"  Losing Trades:    {result['losing_trades']}")
    win_rate = (
        result["winning_trades"] / max(1, result["winning_trades"] + result["losing_trades"]) * 100
    )
    print(f"  Win Rate:         {win_rate:.1f}%")
    print(f"  Max Drawdown:     {result['max_drawdown_pct']}%")
    print()

    print("─── Trade Log ───")
    for t in result["trades"][-20:]:  # Last 20 trades
        pnl_str = f"  PnL: {t['pnl_pct']}%" if "pnl_pct" in t else ""
        print(f"  {t['date']} | {t['type']:4s} | ${t['price']:.2f} | {t['reason']}{pnl_str}")

    if args.output:
        with open(args.output, "w") as f:
            json.dump(result, f, indent=2)
        print(f"\nResults saved to {args.output}")

    print()
    print("=" * 60)


if __name__ == "__main__":
    main()

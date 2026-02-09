#!/usr/bin/env python3
"""
TradeClaw Trade Demo Script
Executes a simulated or real token swap to demonstrate the trading pipeline.

Usage:
  python run_trade_demo.py --mode simulation --chain solana
  python run_trade_demo.py --mode simulation --chain ethereum
  python run_trade_demo.py --mode live --chain solana --from-token USDC --to-token SOL --amount 5

⚠️ WARNING: Using --mode live will execute REAL trades with REAL funds!
"""

import argparse
import os
import sys
import json
from datetime import datetime

# Add parent dir to path for imports
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))


def print_banner():
    print("=" * 60)
    print("🦀 TradeClaw — Trade Demo")
    print("=" * 60)
    print(f"Time: {datetime.utcnow().isoformat()}Z")
    print(f"Mode: {os.getenv('TRADE_MODE', 'simulation')}")
    print(f"OpenClaw Gateway: {os.getenv('OPENCLAW_GATEWAY_URL', 'http://localhost:18789')}")
    print(f"Model: {os.getenv('OPENCLAW_MODEL', 'claude-sonnet-4-20250514')}")
    print(f"Anthropic Key: {'✅ set' if os.getenv('ANTHROPIC_API_KEY') else '❌ not set'}")
    print()


def demo_solana(args):
    """Run a Solana swap demo."""
    from openclaw.skills.market_data.coingecko import get_price
    from openclaw.skills.analysis.technical import compute_indicators
    from openclaw.skills.analysis.signals import evaluate_entry
    from openclaw.skills.execution.solana_swap import swap, get_quote
    from openclaw.skills.execution.wallet_manager import get_solana_balance
    from openclaw.skills.notifications.notify import send_trade_alert

    print("─── Solana Trading Demo ───")
    print()

    # Step 1: Fetch market data
    print("[1/5] Fetching market data...")
    try:
        price_data = get_price("solana", include_24h_change=True)
        print(f"  SOL Price: ${price_data['price_usd']}")
        print(f"  24h Change: {price_data.get('change_24h_pct', 0):.2f}%")
    except Exception as e:
        print(f"  Error fetching price: {e}")
        price_data = {"price_usd": 150, "change_24h_pct": -2}
        print(f"  Using fallback price: ${price_data['price_usd']}")
    print()

    # Step 2: Fetch price history for analysis
    print("[2/5] Fetching price history...")
    try:
        from openclaw.skills.market_data.coingecko import get_price_history

        history = get_price_history("solana", days=14)
        prices = [p[1] for p in history["prices"]]
        print(f"  Got {len(prices)} price points")
    except Exception as e:
        print(f"  Error: {e}")
        # Generate synthetic data for demo
        import random

        base = price_data["price_usd"]
        prices = [base * (1 + random.uniform(-0.05, 0.05)) for _ in range(100)]
        prices.append(base)
        print(f"  Using synthetic data ({len(prices)} points)")
    print()

    # Step 3: Technical analysis
    print("[3/5] Running technical analysis...")
    indicators = compute_indicators(prices)
    if "error" not in indicators:
        print(f"  RSI: {indicators['rsi']['value']}")
        print(f"  MACD Bullish: {indicators['macd']['is_bullish']}")
        print(f"  BB Position: {indicators['bollinger_bands']['price_position']}")
        print(f"  MA Trend: {indicators['moving_averages']['trend']}")
    else:
        print(f"  {indicators['error']}")
    print()

    # Step 4: Generate signal (rule-based + optional AI)
    print("[4/6] Generating trading signal (rule-based)...")
    signal = evaluate_entry(
        indicators,
        strategy_params={
            "buy_dip_pct": 5,
            "rsi_oversold": 30,
            "rsi_overbought": 70,
        },
    )
    print(f"  Signal: {signal['signal'].upper()}")
    print(f"  Confidence: {signal['confidence']}%")
    for reason in signal.get("reasons", []):
        print(f"    - {reason}")
    print()

    # Step 4b: Optional AI analysis via OpenClaw gateway
    print("[4b/6] AI analysis via OpenClaw (optional)...")
    try:
        from openclaw.skills.openclaw_client import analyze_trade_opportunity, check_gateway_health

        gw_health = check_gateway_health()
        if gw_health["connected"] and os.getenv("ANTHROPIC_API_KEY"):
            ai_signal = analyze_trade_opportunity("SOL", indicators)
            print(f"  AI Action: {ai_signal['action'].upper()}")
            print(f"  AI Confidence: {ai_signal['confidence']}%")
            print(f"  AI Reasoning: {ai_signal['reasoning']}")
            if ai_signal.get("model"):
                print(f"  Model: {ai_signal['model']}")
        else:
            if not gw_health["connected"]:
                print(f"  Skipped — OpenClaw gateway not running at {gw_health['gateway_url']}")
                print(f"  Start it with: openclaw gateway")
            else:
                print(f"  Skipped — ANTHROPIC_API_KEY not set")
                print(f"  Get one at: https://console.anthropic.com/")
    except Exception as e:
        print(f"  AI analysis unavailable: {e}")
    print()

    # Step 5: Execute swap
    print("[5/6] Executing swap...")
    from_token = args.from_token or "USDC"
    to_token = args.to_token or "SOL"
    amount = args.amount or 5.0

    simulate = args.mode != "live"
    if not simulate:
        print()
        print("  ⚠️  WARNING: LIVE TRADE — REAL FUNDS WILL BE USED!")
        print(f"  Swapping {amount} {from_token} → {to_token} on Solana MAINNET")
        print()

    result = swap(
        input_token=from_token,
        output_token=to_token,
        amount=amount,
        slippage_bps=50,
        simulate_only=simulate,
    )

    print(f"  Success: {result['success']}")
    print(f"  Mode: {result.get('mode', 'unknown')}")
    if result.get("expected_output"):
        print(f"  Expected Output: {result['expected_output']:.6f} {to_token}")
    if result.get("price_impact_pct"):
        print(f"  Price Impact: {result['price_impact_pct']:.4f}%")
    if result.get("transaction_signature"):
        print(f"  TX: {result['transaction_signature']}")
        print(f"  Explorer: {result['explorer_url']}")
    if result.get("error"):
        print(f"  Error: {result['error']}")
    if result.get("message"):
        print(f"  Message: {result['message']}")

    # Send notification
    try:
        send_trade_alert(result)
        print("  Notification sent!")
    except Exception:
        pass

    print()
    return result


def demo_ethereum(args):
    """Run an Ethereum swap demo."""
    from openclaw.skills.market_data.coingecko import get_price
    from openclaw.skills.market_data.alchemy_rpc import get_gas_price
    from openclaw.skills.execution.ethereum_swap import swap
    from openclaw.skills.notifications.notify import send_trade_alert

    print("─── Ethereum Trading Demo ───")
    print()

    # Step 1: Fetch data
    print("[1/3] Fetching market data...")
    try:
        price_data = get_price("ethereum")
        print(f"  ETH Price: ${price_data['price_usd']}")
    except Exception as e:
        print(f"  Error: {e}")
        price_data = {"price_usd": 3000}
    print()

    # Step 2: Check gas
    print("[2/3] Checking gas prices...")
    try:
        gas = get_gas_price()
        print(f"  Gas: {gas.get('gas_gwei', '?')} gwei")
        print(f"  Est. swap cost: {gas.get('estimated_swap_cost_eth', '?')} ETH")
        print(f"  High gas: {gas.get('is_high', False)}")
    except Exception as e:
        print(f"  Error: {e}")
    print()

    # Step 3: Execute swap
    print("[3/3] Executing swap...")
    from_token = args.from_token or "USDC"
    to_token = args.to_token or "ETH"
    amount = args.amount or 5.0
    simulate = args.mode != "live"

    if not simulate:
        print()
        print("  ⚠️  WARNING: LIVE TRADE — REAL FUNDS WILL BE USED!")
        print(f"  Swapping {amount} {from_token} → {to_token} on Ethereum MAINNET")
        print()

    result = swap(
        input_token=from_token,
        output_token=to_token,
        amount=amount,
        slippage_bps=50,
        simulate_only=simulate,
    )

    print(f"  Success: {result['success']}")
    print(f"  Mode: {result.get('mode', 'unknown')}")
    if result.get("gas_info"):
        print(f"  Gas info: {result['gas_info']}")
    if result.get("transaction_hash"):
        print(f"  TX: {result['transaction_hash']}")
        print(f"  Explorer: {result['explorer_url']}")
    if result.get("error"):
        print(f"  Error: {result['error']}")
    if result.get("message"):
        print(f"  Message: {result['message']}")

    try:
        send_trade_alert(result)
    except Exception:
        pass

    print()
    return result


def main():
    parser = argparse.ArgumentParser(
        description="TradeClaw Trade Demo — Execute simulated or real trades"
    )
    parser.add_argument(
        "--mode",
        choices=["simulation", "live"],
        default="simulation",
        help="Trade mode (default: simulation)",
    )
    parser.add_argument(
        "--chain",
        choices=["solana", "ethereum"],
        default="solana",
        help="Blockchain to trade on (default: solana)",
    )
    parser.add_argument("--from-token", default=None, help="Input token (default: USDC)")
    parser.add_argument("--to-token", default=None, help="Output token (default: SOL/ETH)")
    parser.add_argument(
        "--amount", type=float, default=None, help="Amount to swap in USD (default: 5)"
    )

    args = parser.parse_args()

    # Override env if mode specified
    if args.mode:
        os.environ["TRADE_MODE"] = args.mode

    print_banner()

    if args.chain == "solana":
        demo_solana(args)
    else:
        demo_ethereum(args)

    print("=" * 60)
    print("Demo complete!")
    print("=" * 60)


if __name__ == "__main__":
    main()

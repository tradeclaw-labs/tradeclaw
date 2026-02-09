#!/bin/bash
# ============================================================
# TradeClaw Testnet Setup Script
# Sets up Solana Devnet and Ethereum Sepolia for testing
# ============================================================

set -e

echo "🦀 TradeClaw — Testnet Setup"
echo "======================================="
echo

# Check for Solana CLI
if command -v solana &>/dev/null; then
    echo "✅ Solana CLI found"

    # Set to devnet
    solana config set --url https://api.devnet.solana.com
    echo "  Set to Devnet"

    # Generate test wallet if none exists
    if [ ! -f ~/.config/solana/id.json ]; then
        echo "  Generating test wallet..."
        solana-keygen new --no-bip39-passphrase -o ~/.config/solana/id.json
    fi

    PUBKEY=$(solana address)
    echo "  Wallet: $PUBKEY"

    # Airdrop SOL
    echo "  Requesting airdrop (2 SOL)..."
    solana airdrop 2 || echo "  Airdrop failed (rate limit?). Try again later."

    BALANCE=$(solana balance)
    echo "  Balance: $BALANCE"
else
    echo "⚠️ Solana CLI not found. Install: https://docs.solanalabs.com/cli/install"
    echo "  You can still use TradeClaw with RPC endpoints in .env"
fi

echo

# Check for Foundry (Ethereum)
if command -v cast &>/dev/null; then
    echo "✅ Foundry (cast) found"
    echo "  For Sepolia ETH: https://sepoliafaucet.com/"
else
    echo "ℹ️ Foundry not found. Install: https://getfoundry.sh/"
    echo "  You can still use TradeClaw with Alchemy RPC in .env"
fi

echo
echo "─── Next Steps ───"
echo "1. Copy env.example to .env: cp env.example .env"
echo "2. Add your API keys (Helius, Alchemy, CoinGecko)"
echo "3. Run the demo: python scripts/run_trade_demo.py --mode simulation"
echo
echo "For Solana Devnet SOL: https://faucet.solana.com/"
echo "For Sepolia ETH: https://sepoliafaucet.com/"
echo "======================================="

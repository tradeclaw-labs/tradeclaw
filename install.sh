#!/bin/bash
# ============================================================
# TradeClaw Installation Script
# Installs all dependencies for the full project
# ============================================================

set -e

echo "🦀 TradeClaw — Installation"
echo "======================================="
echo

# Check prerequisites
echo "Checking prerequisites..."

if ! command -v node &>/dev/null; then
    echo "❌ Node.js not found. Install Node.js 18+: https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js 18+ required. Current: $(node -v)"
    exit 1
fi
echo "✅ Node.js $(node -v)"

if ! command -v python3 &>/dev/null; then
    echo "❌ Python 3 not found. Install Python 3.10+: https://python.org/"
    exit 1
fi
echo "✅ Python $(python3 --version)"

if ! command -v npm &>/dev/null; then
    echo "❌ npm not found"
    exit 1
fi
echo "✅ npm $(npm -v)"

# Check for OpenClaw
if command -v openclaw &>/dev/null; then
    echo "✅ OpenClaw CLI found"
else
    echo "⚠️  OpenClaw CLI not found."
    echo "   Install it: https://docs.openclaw.ai/start/getting-started"
    echo "   Run: openclaw onboard --install-daemon"
    echo "   Then: openclaw gateway  (starts on port 18789)"
    echo ""
    echo "   TradeClaw still works without OpenClaw for manual strategies,"
    echo "   but AI agents require the OpenClaw gateway to be running."
fi

echo

# Environment setup
if [ ! -f .env ]; then
    if [ -f env.example ]; then
        echo "📋 Copying env.example to .env..."
        cp env.example .env
        echo "   ⚠️  Edit .env with your keys before running!"
        echo "   Required:"
        echo "     - ANTHROPIC_API_KEY  (from https://console.anthropic.com/)"
        echo "     - Blockchain RPC keys (Helius, Alchemy)"
        echo ""
    fi
fi

# Install Python dependencies
echo
echo "📦 Installing Python dependencies..."
cd openclaw
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi
source venv/bin/activate 2>/dev/null || . venv/bin/activate
pip install -r requirements.txt --quiet
deactivate 2>/dev/null || true
cd ..
echo "✅ Python dependencies installed"

# Install Trading Engine
echo
echo "📦 Installing Trading Engine dependencies..."
cd trading-engine
npm install --silent
cd ..
echo "✅ Trading Engine ready"

# Install Dashboard Backend
echo
echo "📦 Installing Dashboard Backend dependencies..."
cd dashboard/backend
npm install --silent
cd ../..
echo "✅ Dashboard Backend ready"

# Install Dashboard Frontend
echo
echo "📦 Installing Dashboard Frontend dependencies..."
cd dashboard/frontend
npm install --silent
cd ../..
echo "✅ Dashboard Frontend ready"

# Create data directory
mkdir -p data logs

echo
echo "======================================="
echo "🎉 Installation complete!"
echo
echo "Next steps:"
echo "  1. Edit .env with your API keys:"
echo "     - ANTHROPIC_API_KEY (from https://console.anthropic.com/)"
echo "     - HELIUS_API_KEY, ALCHEMY_API_KEY, etc."
echo "  2. Start OpenClaw gateway:"
echo "     openclaw gateway"
echo "  3. Run with Docker:"
echo "     docker compose up --build"
echo "  4. Or manually:"
echo "     cd dashboard/backend && npm run dev"
echo "     cd dashboard/frontend && npm run dev"
echo "     cd trading-engine && npm run dev"
echo "  5. Demo trade:"
echo "     python scripts/run_trade_demo.py --mode simulation"
echo "======================================="

# 🦀 TradeClaw

**AI-Driven Automated Trading on Solana & Ethereum — Powered by OpenClaw**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue.svg)](https://www.docker.com/)
[![Solana](https://img.shields.io/badge/Solana-Integrated-purple.svg)](https://solana.com/)
[![Ethereum](https://img.shields.io/badge/Ethereum-Integrated-blue.svg)](https://ethereum.org/)

> **⚠️ FINANCIAL RISK WARNING**: TradeClaw can execute **real trades** with **real funds**. Cryptocurrency trading involves significant risk of loss. Use simulation mode first. Never trade more than you can afford to lose. This software is provided as-is with no guarantees.

---

## Overview

TradeClaw is an open-source suite of **OpenClaw skills**, a **TypeScript trading engine**, and a **Next.js web dashboard** that enables AI-driven automated trading on **Solana** and **Ethereum** blockchains.

### Key Features

- 🤖 **OpenClaw Integration** — Custom AI agent skills for market monitoring, analysis, and trade execution
- ⚡ **Solana Trading** — Jupiter DEX aggregator swaps via Solana Web3.js
- 💎 **Ethereum Trading** — Uniswap swaps via ethers.js
- 📊 **Web Dashboard** — Real-time performance tracking, trade history, charts, and leaderboards
- 🧪 **Simulation Mode** — Test strategies on testnets (Solana Devnet / Ethereum Sepolia) before going live
- 📈 **Technical Analysis** — RSI, MACD, Bollinger Bands, and custom indicators
- 🔔 **Notifications** — Slack and email alerts for trade events
- 🐳 **Docker Ready** — One-command deployment with Docker Compose
- 🔒 **Security First** — Environment-based key management, slippage protection, trade limits

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    TradeClaw                         │
├─────────────┬──────────────────┬────────────────────┤
│  OpenClaw   │  Trading Engine  │   Web Dashboard    │
│  Skills     │  (TypeScript)    │   (Next.js)        │
│  (Python)   │                  │                    │
├─────────────┼──────────────────┼────────────────────┤
│ • Market    │ • Solana Client  │ • User Auth        │
│   Data      │ • Jupiter Swaps  │ • Trade Charts     │
│ • Analysis  │ • ETH Client     │ • Agent Mgmt       │
│ • Execution │ • Uniswap Swaps  │ • Leaderboard      │
│ • Signals   │ • Strategies     │ • Reports          │
│ • Notify    │ • Backtesting    │ • Wallet Connect   │
└─────────────┴──────────────────┴────────────────────┘
         │              │                │
    ┌────┴────┐    ┌───┴───┐      ┌────┴────┐
    │OpenClaw │    │ DEXes │      │ Express │
    │ Gateway │    │Jupiter│      │ API +   │
    │ :18789  │    │Uniswap│      │ Postgres│
    └─────────┘    └───────┘      └─────────┘
         │
    ┌────┴────┐
    │Anthropic│
    │ Claude  │
    │   API   │
    └─────────┘
```

---

## Prerequisites

- **Node.js** ≥ 18
- **Python** ≥ 3.10
- **Docker** & **Docker Compose** (recommended)
- **Git**
- **OpenClaw** — self-hosted AI agent framework
- **Anthropic API Key** — for Claude AI models

---

## OpenClaw Setup

TradeClaw uses [OpenClaw](https://github.com/openclaw/openclaw) as its AI agent framework. OpenClaw is **self-hosted** — you run it on your own machine.

### 1. Install OpenClaw

```bash
# Install OpenClaw CLI
# Follow: https://docs.openclaw.ai/start/getting-started
openclaw onboard --install-daemon
```

### 2. Get an Anthropic API Key

OpenClaw uses Anthropic's Claude models. Get your API key:

1. Go to **[console.anthropic.com](https://console.anthropic.com/)**
2. Create an account / sign in
3. Navigate to **API Keys** → **Create Key**
4. Copy the key (starts with `sk-ant-...`)

### 3. Start the OpenClaw Gateway

```bash
# Start the gateway (default port: 18789)
openclaw gateway

# Verify it's running
openclaw models status
```

The gateway will be available at `http://localhost:18789`.

### 4. Configure TradeClaw

Add your keys to `.env`:

```bash
OPENCLAW_GATEWAY_URL=http://localhost:18789
ANTHROPIC_API_KEY=sk-ant-your_key_here
OPENCLAW_MODEL=claude-sonnet-4-20250514
```

---

## Quick Start

### 1. Clone & Configure

```bash
git clone https://github.com/your-org/tradeclaw.git
cd tradeclaw
cp env.example .env
# Edit .env with your Anthropic API key, wallet keys, and RPC endpoints
```

### 2. Docker Compose (Recommended)

```bash
# Make sure OpenClaw gateway is running on your host first:
# openclaw gateway

docker compose up --build
```

This starts:
- **PostgreSQL** on port 5432
- **Backend API** on port 4000
- **Frontend Dashboard** on port 3000
- **Trading Engine** connected to testnets

### 3. Manual Setup

```bash
# Install all dependencies
chmod +x install.sh
./install.sh

# Start backend
cd dashboard/backend && npm run dev &

# Start frontend
cd dashboard/frontend && npm run dev &

# Start trading engine
cd trading-engine && npm run dev &
```

### 4. Run a Demo Trade (Simulation)

```bash
# Python demo — executes a simulated swap on Solana Devnet
cd scripts
python run_trade_demo.py --mode simulation --chain solana

# Or Ethereum Sepolia
python run_trade_demo.py --mode simulation --chain ethereum
```

---

## Running a Real Trade

> **⚠️ WARNING**: The following executes a REAL trade with REAL funds on mainnet.

1. Set `TRADE_MODE=live` in your `.env`
2. Add your private key to `SOLANA_PRIVATE_KEY` or `ETHEREUM_PRIVATE_KEY`
3. Ensure you have funds in the wallet
4. Set safety limits: `MAX_TRADE_SIZE_USD`, `MAX_SLIPPAGE_BPS`

```bash
# Execute a real swap: USDC → SOL on Solana mainnet
python scripts/run_trade_demo.py --mode live --chain solana \
  --from-token USDC --to-token SOL --amount 5

# Execute a real swap: USDC → ETH on Ethereum mainnet
python scripts/run_trade_demo.py --mode live --chain ethereum \
  --from-token USDC --to-token ETH --amount 5
```

---

## Project Structure

```
tradeclaw/
├── openclaw/                  # OpenClaw AI agent skills
│   ├── agents/                # Agent configurations (YAML)
│   ├── skills/                # Python skill modules
│   │   ├── market_data/       # Price feeds, RPC data
│   │   ├── analysis/          # Technical indicators, signals
│   │   ├── execution/         # Trade execution (Jupiter, Uniswap)
│   │   └── notifications/     # Slack, email alerts
│   └── config/                # Shared settings
├── trading-engine/            # TypeScript trading engine
│   ├── src/
│   │   ├── solana/            # Solana client, Jupiter SDK
│   │   ├── ethereum/          # Ethereum client, Uniswap SDK
│   │   ├── strategies/        # Trading strategies
│   │   ├── backtesting/       # Historical backtesting
│   │   └── utils/             # Config, logger, safety
│   └── tests/
├── dashboard/
│   ├── backend/               # Express.js API
│   │   ├── src/
│   │   │   ├── routes/        # Auth, trades, agents, webhooks
│   │   │   ├── services/      # Blockchain, OpenClaw sync
│   │   │   └── db/            # Database setup + migrations
│   │   └── tests/
│   └── frontend/              # Next.js dashboard
│       ├── src/
│       │   ├── app/           # Pages (App Router)
│       │   ├── components/    # React components
│       │   ├── lib/           # API client, auth helpers
│       │   └── hooks/         # Custom React hooks
│       └── tests/
├── scripts/                   # Helper scripts
├── tests/                     # E2E and integration tests
├── docker-compose.yml
├── install.sh
└── env.example
```

---

## Configuration

All configuration is via environment variables (see `env.example`):

| Variable | Description | Default |
|---|---|---|
| `TRADE_MODE` | `simulation` or `live` | `simulation` |
| `OPENCLAW_GATEWAY_URL` | OpenClaw gateway endpoint | `http://localhost:18789` |
| `ANTHROPIC_API_KEY` | Anthropic API key for Claude | *(required)* |
| `OPENCLAW_MODEL` | Claude model to use | `claude-sonnet-4-20250514` |
| `SOLANA_RPC_URL` | Solana RPC endpoint | Devnet |
| `ETHEREUM_RPC_URL` | Ethereum RPC endpoint | Sepolia |
| `MAX_TRADE_SIZE_USD` | Maximum single trade in USD | `50` |
| `MAX_SLIPPAGE_BPS` | Maximum slippage in basis points | `100` (1%) |
| `MAX_DAILY_TRADES` | Daily trade limit | `10` |

---

## Testing

```bash
# Trading engine unit tests
cd trading-engine && npm test

# Backend API tests
cd dashboard/backend && npm test

# Frontend tests
cd dashboard/frontend && npm test

# Python skill tests
cd openclaw && python -m pytest tests/

# E2E trade cycle test
cd tests/e2e && npx jest
```

---

## Backtesting

```bash
python scripts/backtest.py \
  --strategy dip_buy \
  --token SOL \
  --start 2025-01-01 \
  --end 2025-12-31 \
  --initial-balance 1000
```

---

## Deployment

### Frontend (Vercel)
```bash
cd dashboard/frontend
npx vercel --prod
```

### Backend (Docker / DigitalOcean)
```bash
docker build -t tradeclaw-backend ./dashboard/backend
docker run -p 4000:4000 --env-file .env tradeclaw-backend
```

### Full Stack (Docker Compose)
```bash
# Ensure OpenClaw gateway is running on host
openclaw gateway &

docker compose -f docker-compose.yml up -d
```

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

---

## License

MIT — See [LICENSE](LICENSE)

---

## Disclaimer

This software is for educational and research purposes. Trading cryptocurrency carries substantial risk. The developers are not responsible for any financial losses incurred through the use of this software. Always start with simulation mode and small amounts.

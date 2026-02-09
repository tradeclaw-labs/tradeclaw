# Contributing to TradeClaw

Thank you for your interest in contributing to TradeClaw! This guide will help you get started.

## Code of Conduct

Be respectful, constructive, and inclusive. We're all here to build great open-source trading tools.

## Getting Started

1. **Fork** the repository
2. **Clone** your fork: `git clone https://github.com/your-username/tradeclaw.git`
3. **Install** dependencies: `./install.sh`
4. **Create** a branch: `git checkout -b feature/my-feature`

## Development Setup

```bash
# Install all dependencies
./install.sh

# Start the backend (terminal 1)
cd dashboard/backend && npm run dev

# Start the frontend (terminal 2)
cd dashboard/frontend && npm run dev

# Start trading engine (terminal 3)
cd trading-engine && npm run dev

# Or use Docker
docker compose up --build
```

## Project Structure

- `openclaw/` — Python OpenClaw skills (market data, analysis, execution)
- `trading-engine/` — TypeScript trading engine (Solana/Ethereum clients, strategies)
- `dashboard/backend/` — Express.js API server
- `dashboard/frontend/` — Next.js web dashboard
- `scripts/` — Helper scripts (demo, backtest, setup)
- `tests/` — E2E and integration tests

## How to Contribute

### Adding a New Trading Strategy

1. Create a new strategy file in `trading-engine/src/strategies/`
2. Implement the strategy class with `execute()` method
3. Register it in `trading-engine/src/index.ts`
4. Add unit tests in `trading-engine/tests/`
5. Create a corresponding OpenClaw agent YAML in `openclaw/agents/`

### Adding a New Blockchain

1. Create a new directory in `trading-engine/src/<chain>/`
2. Implement `client.ts` (RPC connection, wallet)
3. Implement DEX integration (e.g., `dex.ts`)
4. Add Python skills in `openclaw/skills/execution/<chain>_swap.py`
5. Update `openclaw/config/settings.yaml`

### Adding a New Skill

1. Create the skill module in `openclaw/skills/<category>/`
2. Add it to the appropriate agent YAML configuration
3. Write tests in `openclaw/tests/`
4. Update `openclaw/requirements.txt` if new dependencies needed

### Frontend Improvements

1. Components go in `dashboard/frontend/src/components/`
2. Pages use the Next.js App Router in `dashboard/frontend/src/app/`
3. API calls go through `dashboard/frontend/src/lib/api.ts`
4. Use Tailwind CSS for styling (see `tailwind.config.js`)

## Code Quality

### Python
- Follow PEP 8
- Type hints encouraged
- Run tests: `cd openclaw && python -m pytest tests/`

### TypeScript
- Strict mode enabled
- Use interfaces for type definitions
- Run tests: `npm test` in the relevant directory

### General
- No hardcoded API keys or secrets
- Log actions but never sensitive data
- Add safety checks for all trade execution code
- Simulation mode must be the default

## Pull Request Process

1. Ensure all tests pass
2. Update documentation if needed
3. Add a clear description of changes
4. Reference any related issues
5. Request review from maintainers

## Reporting Issues

- Use GitHub Issues
- Include reproduction steps
- Specify your environment (OS, Node version, Python version)
- Mark security vulnerabilities as `[SECURITY]` — please report responsibly

## Financial Disclaimer

When contributing to trade execution code:
- Always default to simulation mode
- Include safety limits and error handling
- Add prominent warnings for mainnet operations
- Never bypass slippage protection or trade limits
- Test thoroughly on testnets first

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

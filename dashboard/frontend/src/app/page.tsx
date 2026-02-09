"use client";

import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-dark-950 via-dark-900 to-dark-950">
      {/* Nav */}
      <nav className="border-b border-dark-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="text-2xl">🦀</span>
            <span className="text-xl font-bold text-white">TradeClaw</span>
          </div>
          <div className="flex items-center space-x-4">
            <Link
              href="/login"
              className="text-dark-300 hover:text-white transition"
            >
              Login
            </Link>
            <Link
              href="/register"
              className="bg-claw-600 hover:bg-claw-700 text-white px-4 py-2 rounded-lg transition"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <main className="max-w-7xl mx-auto px-6 py-20">
        <div className="text-center">
          <h1 className="text-5xl md:text-7xl font-bold mb-6">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-claw-400 to-claw-600">
              AI-Driven
            </span>{" "}
            Trading
          </h1>
          <p className="text-xl md:text-2xl text-dark-300 mb-8 max-w-3xl mx-auto">
            Automated trading on Solana & Ethereum powered by OpenClaw AI agents.
            Monitor markets, analyze signals, and execute trades — all from one dashboard.
          </p>
          <div className="flex items-center justify-center space-x-4">
            <Link
              href="/register"
              className="bg-claw-600 hover:bg-claw-700 text-white px-8 py-3 rounded-lg text-lg font-semibold transition shadow-lg shadow-claw-600/25"
            >
              Start Trading
            </Link>
            <Link
              href="https://github.com/openclaw/openclaw"
              className="border border-dark-600 hover:border-dark-400 text-dark-300 hover:text-white px-8 py-3 rounded-lg text-lg transition"
              target="_blank"
            >
              View on GitHub
            </Link>
          </div>
        </div>

        {/* Features */}
        <div className="grid md:grid-cols-3 gap-8 mt-20">
          <FeatureCard
            icon="⚡"
            title="Solana Trading"
            description="Jupiter DEX aggregator swaps with priority fee management and sub-second execution."
          />
          <FeatureCard
            icon="💎"
            title="Ethereum Trading"
            description="Uniswap V3 integration with gas estimation, MEV protection, and multi-token support."
          />
          <FeatureCard
            icon="🤖"
            title="AI Agents"
            description="OpenClaw-powered agents analyze RSI, MACD, sentiment, and execute autonomously."
          />
          <FeatureCard
            icon="📊"
            title="Real-Time Dashboard"
            description="Track PnL, view trade history, and monitor agent performance with live charts."
          />
          <FeatureCard
            icon="🧪"
            title="Simulation Mode"
            description="Test strategies on testnets before risking real funds. Backtest with historical data."
          />
          <FeatureCard
            icon="🔒"
            title="Security First"
            description="Environment-based key management, trade limits, slippage protection, and circuit breakers."
          />
        </div>

        {/* Warning */}
        <div className="mt-20 bg-yellow-900/20 border border-yellow-800/50 rounded-xl p-6 text-center">
          <p className="text-yellow-400 font-semibold mb-2">
            ⚠️ Financial Risk Warning
          </p>
          <p className="text-dark-300 text-sm">
            Cryptocurrency trading involves significant risk of financial loss.
            TradeClaw can execute real trades with real funds. Always start with
            simulation mode and never invest more than you can afford to lose.
          </p>
        </div>
      </main>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: string;
  title: string;
  description: string;
}) {
  return (
    <div className="bg-dark-800/50 border border-dark-700 rounded-xl p-6 hover:border-claw-600/50 transition">
      <div className="text-3xl mb-4">{icon}</div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-dark-400 text-sm">{description}</p>
    </div>
  );
}

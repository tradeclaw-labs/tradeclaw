"use client";

import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import PerformanceCard from "@/components/PerformanceCard";
import TradeChart from "@/components/TradeChart";
import WalletConnect from "@/components/WalletConnect";
import { api } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import { useRouter } from "next/navigation";

export default function DashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [pnlHistory, setPnlHistory] = useState<any[]>([]);
  const [openclawStatus, setOpenclawStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }

    const fetchData = async () => {
      try {
        const [statsData, pnlData, ocStatus] = await Promise.all([
          api.getTradeStats(),
          api.getPnlHistory(30),
          api.getOpenClawStatus().catch(() => null),
        ]);
        setStats(statsData);
        setPnlHistory(pnlData);
        setOpenclawStatus(ocStatus);
      } catch (error) {
        console.error("Failed to fetch dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-dark-950">
        <Navbar />
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-dark-800 rounded w-1/4"></div>
            <div className="grid grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-24 bg-dark-800 rounded-xl"></div>
              ))}
            </div>
            <div className="h-80 bg-dark-800 rounded-xl"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark-950">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <div className="flex items-center space-x-3">
            {/* OpenClaw gateway status */}
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs border ${
                openclawStatus?.connected
                  ? "bg-green-900/40 text-green-400 border-green-800"
                  : "bg-yellow-900/40 text-yellow-400 border-yellow-800"
              }`}
            >
              🤖 OpenClaw: {openclawStatus?.connected ? "Connected" : "Offline"}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs bg-blue-900/40 text-blue-400 border border-blue-800">
              Simulation Mode
            </span>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <PerformanceCard
            title="Total Trades"
            value={stats?.totalTrades || 0}
            icon="💱"
          />
          <PerformanceCard
            title="Total PnL"
            value={`$${(stats?.totalPnl || 0).toFixed(2)}`}
            trend={(stats?.totalPnl || 0) >= 0 ? "up" : "down"}
            icon="💰"
          />
          <PerformanceCard
            title="Win Rate"
            value={`${((stats?.winRate || 0) * 100).toFixed(1)}%`}
            trend={(stats?.winRate || 0) >= 0.5 ? "up" : "down"}
            icon="🎯"
          />
          <PerformanceCard
            title="Avg PnL"
            value={`${(stats?.avgPnlPct || 0).toFixed(2)}%`}
            trend={(stats?.avgPnlPct || 0) >= 0 ? "up" : "down"}
            icon="📈"
          />
        </div>

        {/* PnL Chart */}
        <div className="mb-8">
          <TradeChart data={pnlHistory} title="PnL Over Time (30 Days)" />
        </div>

        {/* Bottom Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Trades */}
          <div className="lg:col-span-2 bg-dark-800 border border-dark-700 rounded-xl p-5">
            <h3 className="text-lg font-semibold text-white mb-4">
              Recent Trades
            </h3>
            {stats?.recentTrades?.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-dark-400 border-b border-dark-700">
                      <th className="text-left pb-2">Side</th>
                      <th className="text-left pb-2">Pair</th>
                      <th className="text-left pb-2">Chain</th>
                      <th className="text-right pb-2">Amount</th>
                      <th className="text-right pb-2">PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.recentTrades.map((trade: any) => (
                      <tr
                        key={trade.id}
                        className="border-b border-dark-700/50"
                      >
                        <td className="py-2">
                          <span
                            className={`font-medium ${
                              trade.side === "buy"
                                ? "text-green-400"
                                : "text-red-400"
                            }`}
                          >
                            {trade.side.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-2 text-white">
                          {trade.input_token}/{trade.output_token}
                        </td>
                        <td className="py-2 text-dark-400">{trade.chain}</td>
                        <td className="py-2 text-right text-white">
                          ${trade.input_amount?.toFixed(2)}
                        </td>
                        <td
                          className={`py-2 text-right ${
                            (trade.pnl_pct || 0) >= 0
                              ? "text-green-400"
                              : "text-red-400"
                          }`}
                        >
                          {trade.pnl_pct ? `${trade.pnl_pct.toFixed(2)}%` : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-dark-500 text-center py-8">
                No trades yet. Configure an agent to start trading.
              </p>
            )}
          </div>

          {/* Wallet & Chain Stats */}
          <div className="space-y-4">
            <WalletConnect
              onConnect={(addr, chain) =>
                console.log(`Connected: ${addr} (${chain})`)
              }
            />

            {/* Chain Distribution */}
            <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-dark-400 mb-3">
                Chain Distribution
              </h3>
              {stats?.chainStats?.length > 0 ? (
                <div className="space-y-3">
                  {stats.chainStats.map((cs: any) => (
                    <div key={cs.chain}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-white capitalize">
                          {cs.chain === "solana" ? "⚡" : "💎"} {cs.chain}
                        </span>
                        <span className="text-sm text-dark-400">
                          {cs.trades} trades
                        </span>
                      </div>
                      <div className="w-full bg-dark-700 rounded-full h-1.5">
                        <div
                          className="bg-claw-500 h-1.5 rounded-full"
                          style={{
                            width: `${
                              (cs.trades / (stats.totalTrades || 1)) * 100
                            }%`,
                          }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-dark-500 text-sm">No chain data yet</p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

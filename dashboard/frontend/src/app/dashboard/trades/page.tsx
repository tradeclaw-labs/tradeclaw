"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { api } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";

export default function TradesPage() {
  const router = useRouter();
  const [trades, setTrades] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ chain: "", mode: "" });

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }
    fetchTrades();
  }, [filter, router]);

  const fetchTrades = async () => {
    try {
      const params: Record<string, string> = {};
      if (filter.chain) params.chain = filter.chain;
      if (filter.mode) params.mode = filter.mode;
      const data = await api.getTrades(params);
      setTrades(data);
    } catch (error) {
      console.error("Failed to fetch trades:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-950">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-white">Trade History</h1>
          <div className="flex items-center space-x-3">
            <select
              value={filter.chain}
              onChange={(e) =>
                setFilter((prev) => ({ ...prev, chain: e.target.value }))
              }
              className="bg-dark-800 border border-dark-700 rounded-lg px-3 py-1.5 text-sm text-white"
            >
              <option value="">All Chains</option>
              <option value="solana">Solana</option>
              <option value="ethereum">Ethereum</option>
            </select>
            <select
              value={filter.mode}
              onChange={(e) =>
                setFilter((prev) => ({ ...prev, mode: e.target.value }))
              }
              className="bg-dark-800 border border-dark-700 rounded-lg px-3 py-1.5 text-sm text-white"
            >
              <option value="">All Modes</option>
              <option value="simulation">Simulation</option>
              <option value="live">Live</option>
            </select>
          </div>
        </div>

        <div className="bg-dark-800 border border-dark-700 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-dark-900 text-dark-400">
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Side</th>
                  <th className="text-left px-4 py-3">Pair</th>
                  <th className="text-left px-4 py-3">Chain</th>
                  <th className="text-left px-4 py-3">Strategy</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-right px-4 py-3">PnL</th>
                  <th className="text-left px-4 py-3">Mode</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-dark-500">
                      Loading...
                    </td>
                  </tr>
                ) : trades.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-dark-500">
                      No trades found
                    </td>
                  </tr>
                ) : (
                  trades.map((trade) => (
                    <tr
                      key={trade.id}
                      className="border-t border-dark-700/50 hover:bg-dark-700/30 transition"
                    >
                      <td className="px-4 py-3 text-dark-300">
                        {new Date(trade.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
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
                      <td className="px-4 py-3 text-white">
                        {trade.input_token}/{trade.output_token}
                      </td>
                      <td className="px-4 py-3 text-dark-300 capitalize">
                        {trade.chain}
                      </td>
                      <td className="px-4 py-3 text-dark-400">
                        {trade.strategy || "-"}
                      </td>
                      <td className="px-4 py-3 text-right text-white">
                        ${trade.input_amount?.toFixed(2)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-medium ${
                          (trade.pnl_pct || 0) >= 0
                            ? "text-green-400"
                            : "text-red-400"
                        }`}
                      >
                        {trade.pnl_pct
                          ? `${trade.pnl_pct.toFixed(2)}%`
                          : "-"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs ${
                            trade.mode === "live"
                              ? "bg-yellow-900/30 text-yellow-400"
                              : "bg-blue-900/30 text-blue-400"
                          }`}
                        >
                          {trade.mode}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs ${
                            trade.status === "completed"
                              ? "bg-green-900/30 text-green-400"
                              : "bg-red-900/30 text-red-400"
                          }`}
                        >
                          {trade.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

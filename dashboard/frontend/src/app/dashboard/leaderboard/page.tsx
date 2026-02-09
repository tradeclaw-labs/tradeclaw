"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { api } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";

export default function LeaderboardPage() {
  const router = useRouter();
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }

    const fetch = async () => {
      try {
        const data = await api.getLeaderboard();
        setLeaderboard(data);
      } catch (error) {
        console.error("Failed to fetch leaderboard:", error);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [router]);

  const rankBadge = (rank: number) => {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    return `#${rank}`;
  };

  return (
    <div className="min-h-screen bg-dark-950">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white">Leaderboard</h1>
          <p className="text-dark-400 text-sm mt-1">
            Top traders by total PnL (anonymized, opt-in only)
          </p>
        </div>

        <div className="bg-dark-800 border border-dark-700 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-dark-900 text-dark-400">
                <th className="text-left px-6 py-3">Rank</th>
                <th className="text-left px-6 py-3">Trader</th>
                <th className="text-right px-6 py-3">Total Trades</th>
                <th className="text-right px-6 py-3">Total PnL</th>
                <th className="text-right px-6 py-3">Avg PnL %</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-dark-500">
                    Loading...
                  </td>
                </tr>
              ) : leaderboard.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-dark-500">
                    No public traders yet. Opt in via your profile settings.
                  </td>
                </tr>
              ) : (
                leaderboard.map((entry) => (
                  <tr
                    key={entry.rank}
                    className={`border-t border-dark-700/50 hover:bg-dark-700/30 transition ${
                      entry.rank <= 3 ? "bg-dark-800/80" : ""
                    }`}
                  >
                    <td className="px-6 py-4 text-lg">
                      {rankBadge(entry.rank)}
                    </td>
                    <td className="px-6 py-4 font-medium text-white">
                      {entry.name}
                    </td>
                    <td className="px-6 py-4 text-right text-dark-300">
                      {entry.totalTrades}
                    </td>
                    <td
                      className={`px-6 py-4 text-right font-semibold ${
                        entry.totalPnl >= 0 ? "text-green-400" : "text-red-400"
                      }`}
                    >
                      ${entry.totalPnl.toFixed(2)}
                    </td>
                    <td
                      className={`px-6 py-4 text-right ${
                        entry.avgPnlPct >= 0 ? "text-green-400" : "text-red-400"
                      }`}
                    >
                      {entry.avgPnlPct.toFixed(2)}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 text-center text-dark-500 text-xs">
          Leaderboard shows only users who have opted in to public profile.
          Enable in Dashboard &gt; Profile settings.
        </div>
      </main>
    </div>
  );
}

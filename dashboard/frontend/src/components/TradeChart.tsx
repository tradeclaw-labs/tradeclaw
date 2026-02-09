"use client";

import { useEffect, useRef } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface TradeChartProps {
  data: Array<{ date: string; cumPnl: number; pnl: number }>;
  title?: string;
}

export default function TradeChart({ data, title = "PnL Over Time" }: TradeChartProps) {
  const chartData = {
    labels: data.map((d) =>
      new Date(d.date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    ),
    datasets: [
      {
        label: "Cumulative PnL ($)",
        data: data.map((d) => d.cumPnl),
        borderColor: "#22c55e",
        backgroundColor: "rgba(34, 197, 94, 0.1)",
        fill: true,
        tension: 0.3,
        pointRadius: 2,
        pointHoverRadius: 6,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      title: {
        display: true,
        text: title,
        color: "#94a3b8",
        font: { size: 14 },
      },
      tooltip: {
        backgroundColor: "#1e293b",
        borderColor: "#334155",
        borderWidth: 1,
        titleColor: "#f1f5f9",
        bodyColor: "#cbd5e1",
        callbacks: {
          label: (ctx: any) => `PnL: $${ctx.raw.toFixed(2)}`,
        },
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(51, 65, 85, 0.3)" },
        ticks: { color: "#64748b", maxTicksLimit: 10 },
      },
      y: {
        grid: { color: "rgba(51, 65, 85, 0.3)" },
        ticks: {
          color: "#64748b",
          callback: (val: any) => `$${val}`,
        },
      },
    },
  };

  if (data.length === 0) {
    return (
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-6 h-80 flex items-center justify-center">
        <p className="text-dark-500">No trade data yet. Start trading to see your PnL chart.</p>
      </div>
    );
  }

  return (
    <div className="bg-dark-800 border border-dark-700 rounded-xl p-4">
      <div style={{ height: "300px" }}>
        <Line data={chartData} options={options as any} />
      </div>
    </div>
  );
}

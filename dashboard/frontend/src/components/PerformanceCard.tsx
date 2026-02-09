"use client";

interface PerformanceCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: "up" | "down" | "neutral";
  icon?: string;
}

export default function PerformanceCard({
  title,
  value,
  subtitle,
  trend,
  icon,
}: PerformanceCardProps) {
  const trendColors = {
    up: "text-green-400",
    down: "text-red-400",
    neutral: "text-dark-400",
  };

  return (
    <div className="bg-dark-800 border border-dark-700 rounded-xl p-5 hover:border-dark-600 transition">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm text-dark-400">{title}</p>
        {icon && <span className="text-lg">{icon}</span>}
      </div>
      <p
        className={`text-2xl font-bold ${
          trend ? trendColors[trend] : "text-white"
        }`}
      >
        {value}
      </p>
      {subtitle && (
        <p className="text-xs text-dark-500 mt-1">{subtitle}</p>
      )}
    </div>
  );
}

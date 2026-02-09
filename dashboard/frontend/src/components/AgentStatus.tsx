"use client";

interface Agent {
  id: string;
  name: string;
  status: string;
  total_trades: number;
  total_pnl_usd: number;
  last_run: string | null;
}

interface AgentStatusProps {
  agents: Agent[];
  onToggle?: (id: string, status: string) => void;
  onDelete?: (id: string) => void;
}

export default function AgentStatus({
  agents,
  onToggle,
  onDelete,
}: AgentStatusProps) {
  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      running: "bg-green-900/40 text-green-400 border-green-800",
      stopped: "bg-dark-700 text-dark-400 border-dark-600",
      error: "bg-red-900/40 text-red-400 border-red-800",
    };
    return colors[status] || colors.stopped;
  };

  if (agents.length === 0) {
    return (
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-8 text-center">
        <p className="text-dark-500 mb-2">No agents configured</p>
        <p className="text-dark-600 text-sm">
          Create an agent to start automated trading
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {agents.map((agent) => (
        <div
          key={agent.id}
          className="bg-dark-800 border border-dark-700 rounded-xl p-4 flex items-center justify-between"
        >
          <div className="flex items-center space-x-4">
            <div className="text-2xl">🤖</div>
            <div>
              <p className="font-medium text-white">{agent.name}</p>
              <div className="flex items-center space-x-3 mt-1">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${statusBadge(
                    agent.status
                  )}`}
                >
                  {agent.status}
                </span>
                <span className="text-xs text-dark-500">
                  {agent.total_trades} trades
                </span>
                <span
                  className={`text-xs ${
                    agent.total_pnl_usd >= 0 ? "text-green-400" : "text-red-400"
                  }`}
                >
                  ${agent.total_pnl_usd.toFixed(2)} PnL
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {onToggle && (
              <button
                onClick={() =>
                  onToggle(
                    agent.id,
                    agent.status === "running" ? "stopped" : "running"
                  )
                }
                className={`px-3 py-1.5 rounded-lg text-sm transition ${
                  agent.status === "running"
                    ? "bg-red-900/30 text-red-400 hover:bg-red-900/50"
                    : "bg-claw-900/30 text-claw-400 hover:bg-claw-900/50"
                }`}
              >
                {agent.status === "running" ? "Stop" : "Start"}
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => onDelete(agent.id)}
                className="px-3 py-1.5 rounded-lg text-sm text-dark-500 hover:text-red-400 hover:bg-dark-700 transition"
              >
                Delete
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

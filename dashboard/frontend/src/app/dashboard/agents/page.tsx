"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import AgentStatus from "@/components/AgentStatus";
import { api } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";

export default function AgentsPage() {
  const router = useRouter();
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newAgentName, setNewAgentName] = useState("");

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }
    fetchAgents();
  }, [router]);

  const fetchAgents = async () => {
    try {
      const data = await api.getAgents();
      setAgents(data);
    } catch (error) {
      console.error("Failed to fetch agents:", error);
    } finally {
      setLoading(false);
    }
  };

  const createAgent = async () => {
    if (!newAgentName.trim()) return;
    try {
      const agent = await api.createAgent(newAgentName);
      setAgents((prev) => [agent, ...prev]);
      setNewAgentName("");
      setShowCreate(false);
    } catch (error) {
      console.error("Failed to create agent:", error);
    }
  };

  const toggleAgent = async (id: string, status: string) => {
    try {
      await api.updateAgent(id, { status });
      setAgents((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status } : a))
      );
    } catch (error) {
      console.error("Failed to update agent:", error);
    }
  };

  const deleteAgent = async (id: string) => {
    if (!confirm("Delete this agent?")) return;
    try {
      await api.deleteAgent(id);
      setAgents((prev) => prev.filter((a) => a.id !== id));
    } catch (error) {
      console.error("Failed to delete agent:", error);
    }
  };

  return (
    <div className="min-h-screen bg-dark-950">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-white">Trading Agents</h1>
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="bg-claw-600 hover:bg-claw-700 text-white px-4 py-2 rounded-lg text-sm transition"
          >
            + New Agent
          </button>
        </div>

        {/* Create Agent Form */}
        {showCreate && (
          <div className="bg-dark-800 border border-dark-700 rounded-xl p-5 mb-6">
            <h3 className="text-lg font-semibold text-white mb-4">
              Create New Agent
            </h3>
            <div className="flex items-end space-x-4">
              <div className="flex-1">
                <label className="block text-sm text-dark-400 mb-1">
                  Agent Name
                </label>
                <input
                  type="text"
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  className="w-full bg-dark-900 border border-dark-600 rounded-lg px-4 py-2.5 text-white placeholder-dark-500 focus:outline-none focus:border-claw-500"
                  placeholder="e.g., SOL Dip Buyer"
                />
              </div>
              <button
                onClick={createAgent}
                className="bg-claw-600 hover:bg-claw-700 text-white px-6 py-2.5 rounded-lg transition"
              >
                Create
              </button>
              <button
                onClick={() => setShowCreate(false)}
                className="text-dark-400 hover:text-white px-4 py-2.5 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Agent List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 bg-dark-800 rounded-xl animate-pulse"
              ></div>
            ))}
          </div>
        ) : (
          <AgentStatus
            agents={agents}
            onToggle={toggleAgent}
            onDelete={deleteAgent}
          />
        )}

        {/* Info */}
        <div className="mt-8 bg-dark-800/50 border border-dark-700 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-dark-300 mb-2">
            How Agents Work
          </h3>
          <ul className="text-dark-400 text-sm space-y-1">
            <li>
              - Agents are powered by OpenClaw and run on configurable schedules
            </li>
            <li>
              - Each agent monitors specific tokens and executes based on technical signals
            </li>
            <li>
              - Agents run in simulation mode by default (set TRADE_MODE=live for real trades)
            </li>
            <li>
              - Configure agent YAML files in the <code className="text-claw-400">openclaw/agents/</code> directory
            </li>
          </ul>
        </div>
      </main>
    </div>
  );
}

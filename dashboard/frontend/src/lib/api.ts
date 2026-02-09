/**
 * API client for the TradeClaw Dashboard backend.
 */

import axios from "axios";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

const client = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
});

// Add auth token to requests
client.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Handle 401 responses
client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export const api = {
  // Auth
  login: async (email: string, password: string) => {
    const { data } = await client.post("/auth/login", { email, password });
    return data;
  },

  register: async (
    email: string,
    password: string,
    displayName?: string,
    walletAddress?: string
  ) => {
    const { data } = await client.post("/auth/register", {
      email,
      password,
      displayName,
      walletAddress,
    });
    return data;
  },

  getProfile: async () => {
    const { data } = await client.get("/auth/profile");
    return data.user;
  },

  updateProfile: async (updates: Record<string, any>) => {
    const { data } = await client.put("/auth/profile", updates);
    return data;
  },

  // Trades
  getTrades: async (params?: Record<string, string>) => {
    const { data } = await client.get("/trades", { params });
    return data.trades;
  },

  getTrade: async (id: string) => {
    const { data } = await client.get(`/trades/${id}`);
    return data.trade;
  },

  getTradeStats: async () => {
    const { data } = await client.get("/trades/stats/summary");
    return data;
  },

  getPnlHistory: async (days: number = 30) => {
    const { data } = await client.get("/trades/stats/pnl-history", {
      params: { days },
    });
    return data.pnlHistory;
  },

  getLeaderboard: async () => {
    const { data } = await client.get("/trades/stats/leaderboard");
    return data.leaderboard;
  },

  // Agents
  getAgents: async () => {
    const { data } = await client.get("/agents");
    return data.agents;
  },

  createAgent: async (name: string, config?: Record<string, any>) => {
    const { data } = await client.post("/agents", { name, config });
    return data.agent;
  },

  updateAgent: async (id: string, updates: Record<string, any>) => {
    const { data } = await client.put(`/agents/${id}`, updates);
    return data;
  },

  deleteAgent: async (id: string) => {
    const { data } = await client.delete(`/agents/${id}`);
    return data;
  },

  // Health
  getHealth: async () => {
    const { data } = await client.get("/health");
    return data;
  },

  // OpenClaw
  getOpenClawStatus: async () => {
    const { data } = await client.get("/openclaw/status");
    return data;
  },
};

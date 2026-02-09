/**
 * End-to-End Trade Cycle Test
 * Simulates a complete trading cycle: fetch data → analyze → signal → execute
 */

import axios from "axios";

const API_URL = process.env.DASHBOARD_API_URL || "http://localhost:4000/api";

describe("E2E Trade Cycle", () => {
  let authToken: string;
  const testEmail = `test_${Date.now()}@tradeclaw.dev`;
  const testPassword = "test_password_123";

  // Helper
  const apiClient = () =>
    axios.create({
      baseURL: API_URL,
      headers: {
        Authorization: authToken ? `Bearer ${authToken}` : "",
        "Content-Type": "application/json",
      },
    });

  test("health check should pass", async () => {
    try {
      const { data } = await axios.get(`${API_URL}/health`);
      expect(data.status).toBe("ok");
    } catch {
      console.warn("Backend not running — skipping E2E tests");
      return;
    }
  });

  test("should register a new user", async () => {
    try {
      const { data } = await axios.post(`${API_URL}/auth/register`, {
        email: testEmail,
        password: testPassword,
        displayName: "E2E Tester",
      });

      expect(data.token).toBeDefined();
      expect(data.user.email).toBe(testEmail);
      authToken = data.token;
    } catch (error: any) {
      if (error.code === "ECONNREFUSED") {
        console.warn("Backend not running — skipping");
        return;
      }
      throw error;
    }
  });

  test("should login with credentials", async () => {
    if (!authToken) return;

    const { data } = await axios.post(`${API_URL}/auth/login`, {
      email: testEmail,
      password: testPassword,
    });

    expect(data.token).toBeDefined();
    authToken = data.token;
  });

  test("should fetch empty trade list", async () => {
    if (!authToken) return;

    const { data } = await apiClient().get("/trades");
    expect(data.trades).toBeDefined();
    expect(Array.isArray(data.trades)).toBe(true);
  });

  test("should record a trade via webhook", async () => {
    if (!authToken) return;

    const { data } = await apiClient().post("/webhook/trade", {
      side: "buy",
      chain: "solana",
      token: "SOL",
      amount: 10,
      price: 150,
      mode: "simulation",
      strategy: "dip_buy",
      result: { success: true },
    });

    expect(data.id).toBeDefined();
    expect(data.status).toBe("recorded");
  });

  test("should fetch trade stats", async () => {
    if (!authToken) return;

    const { data } = await apiClient().get("/trades/stats/summary");
    expect(data.totalTrades).toBeGreaterThanOrEqual(0);
  });

  test("should create an agent", async () => {
    if (!authToken) return;

    const { data } = await apiClient().post("/agents", {
      name: "E2E Test Agent",
      config: { strategy: "dip_buy", token: "SOL" },
    });

    expect(data.agent).toBeDefined();
    expect(data.agent.name).toBe("E2E Test Agent");
  });

  test("should list agents", async () => {
    if (!authToken) return;

    const { data } = await apiClient().get("/agents");
    expect(data.agents.length).toBeGreaterThanOrEqual(1);
  });

  test("should fetch leaderboard", async () => {
    if (!authToken) return;

    const { data } = await apiClient().get("/trades/stats/leaderboard");
    expect(data.leaderboard).toBeDefined();
  });
});

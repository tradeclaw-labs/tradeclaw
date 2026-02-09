/**
 * OpenClaw Service
 * Handles communication with the OpenClaw gateway for AI agent operations.
 *
 * OpenClaw Gateway:
 *   - Default URL: http://localhost:18789
 *   - Install: https://docs.openclaw.ai/start/getting-started
 *   - Start:   openclaw gateway
 *   - Uses Anthropic API key for Claude models
 */

import axios, { AxiosInstance } from "axios";
import { logger } from "../utils/logger";

export class OpenClawService {
  private client: AxiosInstance;
  private gatewayUrl: string;
  private model: string;
  private connected: boolean = false;

  constructor() {
    this.gatewayUrl =
      process.env.OPENCLAW_GATEWAY_URL || "http://localhost:18789";
    this.model = process.env.OPENCLAW_MODEL || "claude-sonnet-4-20250514";

    this.client = axios.create({
      baseURL: this.gatewayUrl,
      timeout: 30000,
      headers: {
        "Content-Type": "application/json",
        ...(process.env.ANTHROPIC_API_KEY
          ? { "x-api-key": process.env.ANTHROPIC_API_KEY }
          : {}),
      },
    });
  }

  /**
   * Check if the OpenClaw gateway is reachable.
   */
  async checkHealth(): Promise<{
    connected: boolean;
    gateway_url: string;
    model: string;
    error?: string;
  }> {
    try {
      const resp = await this.client.get("/health", { timeout: 5000 });
      this.connected = true;
      return {
        connected: true,
        gateway_url: this.gatewayUrl,
        model: this.model,
      };
    } catch (error: any) {
      this.connected = false;
      const msg = error.code === "ECONNREFUSED"
        ? "Gateway not running. Start it with: openclaw gateway"
        : error.message;
      return {
        connected: false,
        gateway_url: this.gatewayUrl,
        model: this.model,
        error: msg,
      };
    }
  }

  /**
   * Send a prompt to the OpenClaw gateway and get a response.
   * This is used for AI-powered trade analysis.
   */
  async chat(
    systemPrompt: string,
    userMessage: string,
    maxTokens: number = 4096
  ): Promise<{ content: string; model: string; usage?: any }> {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error(
        "ANTHROPIC_API_KEY not set. Get one at https://console.anthropic.com/"
      );
    }

    try {
      // Send request through OpenClaw gateway
      // The gateway proxies to Anthropic's Messages API
      const resp = await this.client.post("/v1/messages", {
        model: this.model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      });

      const data = resp.data;
      return {
        content: data.content?.[0]?.text || "",
        model: data.model || this.model,
        usage: data.usage,
      };
    } catch (error: any) {
      logger.error(`OpenClaw chat error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Ask the AI to analyze market data and suggest a trade action.
   */
  async analyzeMarket(
    token: string,
    indicators: Record<string, any>,
    sentiment: Record<string, any> | null = null
  ): Promise<{
    action: string;
    confidence: number;
    reasoning: string;
  }> {
    const systemPrompt = `You are a cryptocurrency trading analyst AI. Analyze the provided market data and return a JSON response with:
- "action": one of "buy", "sell", or "hold"
- "confidence": 0-100 integer
- "reasoning": brief explanation

Be conservative. Only recommend trades with high confidence. Always consider risk management.`;

    const dataStr = JSON.stringify({ token, indicators, sentiment }, null, 2);
    const userMessage = `Analyze this market data for ${token} and recommend an action:\n\n${dataStr}`;

    try {
      const resp = await this.chat(systemPrompt, userMessage, 1024);

      // Parse JSON from response
      const jsonMatch = resp.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          action: parsed.action || "hold",
          confidence: parsed.confidence || 0,
          reasoning: parsed.reasoning || "No reasoning provided",
        };
      }

      return {
        action: "hold",
        confidence: 0,
        reasoning: "Could not parse AI response",
      };
    } catch (error: any) {
      logger.error(`Market analysis error: ${error.message}`);
      return {
        action: "hold",
        confidence: 0,
        reasoning: `AI analysis unavailable: ${error.message}`,
      };
    }
  }

  /**
   * Get the gateway status for the dashboard.
   */
  getStatus() {
    return {
      connected: this.connected,
      gateway_url: this.gatewayUrl,
      model: this.model,
      has_api_key: !!process.env.ANTHROPIC_API_KEY,
    };
  }
}

// Singleton instance
export const openclawService = new OpenClawService();

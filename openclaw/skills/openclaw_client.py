"""
OpenClaw Gateway Client
Handles communication with the self-hosted OpenClaw gateway.

OpenClaw Setup:
  1. Install: https://docs.openclaw.ai/start/getting-started
     $ openclaw onboard --install-daemon
  2. Set Anthropic key: export ANTHROPIC_API_KEY="sk-ant-..."
     Get one at: https://console.anthropic.com/
  3. Start gateway: $ openclaw gateway  (default port: 18789)
  4. Verify: $ openclaw models status
"""

import os
import logging
from typing import Optional

import requests

logger = logging.getLogger("tradeclaw.openclaw_client")

# Default OpenClaw gateway URL (self-hosted, runs locally)
DEFAULT_GATEWAY_URL = "http://localhost:18789"
DEFAULT_MODEL = "claude-sonnet-4-20250514"


def _get_gateway_url() -> str:
    """Get the OpenClaw gateway URL from environment."""
    return os.getenv("OPENCLAW_GATEWAY_URL", DEFAULT_GATEWAY_URL)


def _get_model() -> str:
    """Get the OpenClaw model to use."""
    return os.getenv("OPENCLAW_MODEL", DEFAULT_MODEL)


def _get_headers() -> dict:
    """Build request headers with Anthropic API key."""
    headers = {
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
    }
    api_key = os.getenv("ANTHROPIC_API_KEY", "")
    if api_key:
        headers["x-api-key"] = api_key
    return headers


def check_gateway_health() -> dict:
    """
    Check if the OpenClaw gateway is running and reachable.

    Returns:
        dict with connection status
    """
    gateway_url = _get_gateway_url()
    try:
        resp = requests.get(f"{gateway_url}/health", timeout=5)
        return {
            "connected": True,
            "gateway_url": gateway_url,
            "model": _get_model(),
            "status_code": resp.status_code,
        }
    except requests.ConnectionError:
        return {
            "connected": False,
            "gateway_url": gateway_url,
            "error": "Gateway not running. Start with: openclaw gateway",
        }
    except Exception as e:
        return {
            "connected": False,
            "gateway_url": gateway_url,
            "error": str(e),
        }


def chat(
    system_prompt: str,
    user_message: str,
    max_tokens: int = 4096,
    temperature: float = 0.1,
) -> dict:
    """
    Send a chat request through the OpenClaw gateway to Claude.

    Args:
        system_prompt: System instructions for the AI
        user_message: User message / data to analyze
        max_tokens: Maximum tokens in response
        temperature: Model temperature (0 = deterministic, 1 = creative)

    Returns:
        dict with AI response content and metadata
    """
    api_key = os.getenv("ANTHROPIC_API_KEY", "")
    if not api_key:
        raise ValueError(
            "ANTHROPIC_API_KEY not set. "
            "Get one at https://console.anthropic.com/ and add to .env"
        )

    gateway_url = _get_gateway_url()
    model = _get_model()

    payload = {
        "model": model,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "system": system_prompt,
        "messages": [{"role": "user", "content": user_message}],
    }

    try:
        resp = requests.post(
            f"{gateway_url}/v1/messages",
            headers=_get_headers(),
            json=payload,
            timeout=30,
        )
        resp.raise_for_status()
        data = resp.json()

        content = ""
        if data.get("content"):
            content = data["content"][0].get("text", "")

        return {
            "content": content,
            "model": data.get("model", model),
            "usage": data.get("usage", {}),
            "stop_reason": data.get("stop_reason", ""),
        }
    except requests.ConnectionError:
        raise ConnectionError(
            f"Cannot reach OpenClaw gateway at {gateway_url}. "
            f"Start it with: openclaw gateway"
        )
    except requests.HTTPError as e:
        logger.error(f"OpenClaw API error: {e.response.status_code} — {e.response.text}")
        raise
    except Exception as e:
        logger.error(f"OpenClaw chat error: {e}")
        raise


def analyze_trade_opportunity(
    token: str,
    indicators: dict,
    sentiment: dict = None,
) -> dict:
    """
    Ask Claude to analyze market data and suggest a trade action.

    Args:
        token: Token symbol (e.g., "SOL", "ETH")
        indicators: Technical indicators from analysis.technical
        sentiment: Optional sentiment data

    Returns:
        dict with action, confidence, and reasoning
    """
    import json

    system_prompt = """You are a cryptocurrency trading analyst AI.
Analyze the provided market data and return a JSON response with:
- "action": one of "buy", "sell", or "hold"
- "confidence": 0-100 integer
- "reasoning": brief explanation (1-2 sentences)

Be conservative. Only recommend buy/sell with high confidence.
Default to "hold" when uncertain. Always consider risk."""

    data_str = json.dumps(
        {"token": token, "indicators": indicators, "sentiment": sentiment},
        indent=2,
        default=str,
    )
    user_message = f"Analyze this market data for {token}:\n\n{data_str}"

    try:
        resp = chat(system_prompt, user_message, max_tokens=512, temperature=0.1)
        content = resp["content"]

        # Parse JSON from response
        import re
        json_match = re.search(r"\{[\s\S]*\}", content)
        if json_match:
            parsed = json.loads(json_match.group())
            return {
                "action": parsed.get("action", "hold"),
                "confidence": parsed.get("confidence", 0),
                "reasoning": parsed.get("reasoning", "No reasoning provided"),
                "model": resp.get("model", ""),
            }

        return {
            "action": "hold",
            "confidence": 0,
            "reasoning": "Could not parse AI response",
        }
    except (ConnectionError, ValueError) as e:
        logger.warning(f"AI analysis unavailable: {e}")
        return {
            "action": "hold",
            "confidence": 0,
            "reasoning": f"AI unavailable: {e}",
        }
    except Exception as e:
        logger.error(f"Trade analysis error: {e}")
        return {
            "action": "hold",
            "confidence": 0,
            "reasoning": f"Error: {e}",
        }

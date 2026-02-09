"""
CoinGecko Market Data Skill
Fetches real-time and historical price data from the CoinGecko API.
"""

import os
import time
import logging
from typing import Optional
from datetime import datetime, timedelta

import requests

logger = logging.getLogger("tradeclaw.market_data.coingecko")

COINGECKO_BASE_URL = "https://api.coingecko.com/api/v3"
_rate_limit_last_call = 0.0
_rate_limit_interval = 2.0  # seconds between calls (free tier)


def _get_headers() -> dict:
    """Build request headers with optional API key."""
    headers = {"Accept": "application/json"}
    api_key = os.getenv("COINGECKO_API_KEY")
    if api_key:
        headers["x-cg-demo-api-key"] = api_key
    return headers


def _rate_limited_get(url: str, params: dict = None) -> dict:
    """Make a rate-limited GET request to CoinGecko."""
    global _rate_limit_last_call
    elapsed = time.time() - _rate_limit_last_call
    if elapsed < _rate_limit_interval:
        time.sleep(_rate_limit_interval - elapsed)

    response = requests.get(url, headers=_get_headers(), params=params, timeout=30)
    _rate_limit_last_call = time.time()

    if response.status_code == 429:
        logger.warning("CoinGecko rate limit hit, waiting 60s...")
        time.sleep(60)
        response = requests.get(url, headers=_get_headers(), params=params, timeout=30)

    response.raise_for_status()
    return response.json()


def get_price(
    token_id: str,
    vs_currency: str = "usd",
    include_24h_change: bool = True,
    include_market_cap: bool = False,
) -> dict:
    """
    Fetch current price for a token from CoinGecko.

    Args:
        token_id: CoinGecko token ID (e.g., "solana", "ethereum")
        vs_currency: Quote currency (default: "usd")
        include_24h_change: Include 24h price change percentage
        include_market_cap: Include market cap data

    Returns:
        dict with price data:
        {
            "token": "solana",
            "price_usd": 150.42,
            "change_24h_pct": -2.3,
            "market_cap": 65000000000,
            "timestamp": "2026-02-09T12:00:00Z"
        }
    """
    params = {
        "ids": token_id,
        "vs_currencies": vs_currency,
        "include_24hr_change": str(include_24h_change).lower(),
        "include_market_cap": str(include_market_cap).lower(),
    }

    data = _rate_limited_get(f"{COINGECKO_BASE_URL}/simple/price", params)

    if token_id not in data:
        raise ValueError(f"Token '{token_id}' not found on CoinGecko")

    token_data = data[token_id]
    result = {
        "token": token_id,
        "price_usd": token_data.get(vs_currency, 0),
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }

    if include_24h_change:
        result["change_24h_pct"] = token_data.get(f"{vs_currency}_24h_change", 0)

    if include_market_cap:
        result["market_cap"] = token_data.get(f"{vs_currency}_market_cap", 0)

    logger.info(f"Price for {token_id}: ${result['price_usd']}")
    return result


def get_price_history(
    token_id: str,
    vs_currency: str = "usd",
    days: int = 30,
) -> dict:
    """
    Fetch historical price data for technical analysis.

    Args:
        token_id: CoinGecko token ID
        vs_currency: Quote currency
        days: Number of days of history (1, 7, 14, 30, 90, 180, 365)

    Returns:
        dict with price history:
        {
            "token": "solana",
            "prices": [[timestamp_ms, price], ...],
            "volumes": [[timestamp_ms, volume], ...],
            "total_points": 720
        }
    """
    params = {
        "vs_currency": vs_currency,
        "days": days,
    }

    data = _rate_limited_get(
        f"{COINGECKO_BASE_URL}/coins/{token_id}/market_chart", params
    )

    result = {
        "token": token_id,
        "prices": data.get("prices", []),
        "volumes": data.get("total_volumes", []),
        "total_points": len(data.get("prices", [])),
    }

    logger.info(f"Fetched {result['total_points']} price points for {token_id}")
    return result


def get_multiple_prices(token_ids: list[str], vs_currency: str = "usd") -> dict:
    """
    Fetch prices for multiple tokens in a single request.

    Args:
        token_ids: List of CoinGecko token IDs
        vs_currency: Quote currency

    Returns:
        dict mapping token_id -> price data
    """
    ids_str = ",".join(token_ids)
    params = {
        "ids": ids_str,
        "vs_currencies": vs_currency,
        "include_24hr_change": "true",
    }

    data = _rate_limited_get(f"{COINGECKO_BASE_URL}/simple/price", params)

    results = {}
    for token_id in token_ids:
        if token_id in data:
            results[token_id] = {
                "price_usd": data[token_id].get(vs_currency, 0),
                "change_24h_pct": data[token_id].get(f"{vs_currency}_24h_change", 0),
            }
        else:
            results[token_id] = {"price_usd": 0, "change_24h_pct": 0, "error": "not_found"}

    return results


def get_trending() -> list[dict]:
    """Fetch trending tokens from CoinGecko."""
    data = _rate_limited_get(f"{COINGECKO_BASE_URL}/search/trending")
    coins = data.get("coins", [])
    return [
        {
            "name": c["item"]["name"],
            "symbol": c["item"]["symbol"],
            "id": c["item"]["id"],
            "market_cap_rank": c["item"].get("market_cap_rank"),
        }
        for c in coins
    ]

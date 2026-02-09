"""
Sentiment Analysis Skill
Analyzes market sentiment from social media and news sources.
"""

import os
import logging
from datetime import datetime

import requests

logger = logging.getLogger("tradeclaw.analysis.sentiment")


def analyze_fear_greed() -> dict:
    """
    Fetch the Crypto Fear & Greed Index.

    Returns:
        dict with current sentiment data
    """
    try:
        response = requests.get(
            "https://api.alternative.me/fng/?limit=7",
            timeout=15,
        )
        response.raise_for_status()
        data = response.json().get("data", [])

        if not data:
            return {"error": "No fear/greed data available"}

        current = data[0]
        return {
            "value": int(current.get("value", 50)),
            "classification": current.get("value_classification", "Neutral"),
            "timestamp": current.get("timestamp"),
            "trend": _compute_trend([int(d.get("value", 50)) for d in data]),
            "history_7d": [
                {
                    "value": int(d.get("value", 50)),
                    "classification": d.get("value_classification", ""),
                    "date": datetime.fromtimestamp(int(d.get("timestamp", 0))).strftime(
                        "%Y-%m-%d"
                    ),
                }
                for d in data
            ],
        }
    except Exception as e:
        logger.error(f"Error fetching fear/greed index: {e}")
        return {"error": str(e), "value": 50, "classification": "Neutral"}


def _compute_trend(values: list[int]) -> str:
    """Compute sentiment trend from recent values."""
    if len(values) < 2:
        return "stable"
    avg_recent = sum(values[:3]) / min(3, len(values))
    avg_older = sum(values[3:]) / max(1, len(values) - 3)
    diff = avg_recent - avg_older
    if diff > 5:
        return "improving"
    elif diff < -5:
        return "declining"
    return "stable"


def get_social_metrics(token_id: str) -> dict:
    """
    Fetch social engagement metrics for a token from CoinGecko.

    Args:
        token_id: CoinGecko token ID

    Returns:
        dict with social engagement data
    """
    headers = {"Accept": "application/json"}
    api_key = os.getenv("COINGECKO_API_KEY")
    if api_key:
        headers["x-cg-demo-api-key"] = api_key

    try:
        response = requests.get(
            f"https://api.coingecko.com/api/v3/coins/{token_id}",
            headers=headers,
            params={
                "localization": "false",
                "tickers": "false",
                "market_data": "false",
                "community_data": "true",
                "developer_data": "false",
            },
            timeout=30,
        )
        response.raise_for_status()
        data = response.json()
        community = data.get("community_data", {})

        return {
            "token": token_id,
            "twitter_followers": community.get("twitter_followers", 0),
            "reddit_subscribers": community.get("reddit_subscribers", 0),
            "reddit_active_accounts": community.get("reddit_accounts_active_48h", 0),
            "telegram_members": community.get("telegram_channel_user_count", 0),
            "sentiment_up_pct": data.get("sentiment_votes_up_percentage", 50),
            "sentiment_down_pct": data.get("sentiment_votes_down_percentage", 50),
        }
    except Exception as e:
        logger.error(f"Error fetching social metrics: {e}")
        return {"token": token_id, "error": str(e)}


def compute_sentiment_score(
    fear_greed: dict,
    social: dict,
    price_change_24h: float = 0,
) -> dict:
    """
    Compute a composite sentiment score (0-100).

    Args:
        fear_greed: Fear & greed data from analyze_fear_greed()
        social: Social metrics from get_social_metrics()
        price_change_24h: 24h price change percentage

    Returns:
        dict with composite sentiment score and signal
    """
    scores = []
    weights = []

    # Fear & Greed component (weight: 0.4)
    fg_value = fear_greed.get("value", 50)
    scores.append(fg_value)
    weights.append(0.4)

    # Social sentiment component (weight: 0.3)
    social_up = social.get("sentiment_up_pct", 50)
    scores.append(social_up)
    weights.append(0.3)

    # Price momentum component (weight: 0.3)
    # Normalize 24h change to 0-100 scale
    price_score = min(100, max(0, 50 + price_change_24h * 5))
    scores.append(price_score)
    weights.append(0.3)

    # Weighted average
    composite = sum(s * w for s, w in zip(scores, weights))

    # Determine signal
    if composite >= 70:
        signal = "bullish"
    elif composite >= 55:
        signal = "slightly_bullish"
    elif composite >= 45:
        signal = "neutral"
    elif composite >= 30:
        signal = "slightly_bearish"
    else:
        signal = "bearish"

    return {
        "composite_score": round(composite, 1),
        "signal": signal,
        "components": {
            "fear_greed": fg_value,
            "social_sentiment": round(social_up, 1),
            "price_momentum": round(price_score, 1),
        },
    }

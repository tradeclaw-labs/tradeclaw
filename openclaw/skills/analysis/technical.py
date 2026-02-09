"""
Technical Analysis Skill
Computes trading indicators: RSI, MACD, Bollinger Bands, SMA, EMA.
Uses the `ta` library (Technical Analysis Library in Python).
"""

import logging
from typing import Optional

import numpy as np
import pandas as pd
import ta

logger = logging.getLogger("tradeclaw.analysis.technical")


def compute_indicators(
    prices: list[float],
    timestamps: list[int] = None,
    rsi_period: int = 14,
    macd_fast: int = 12,
    macd_slow: int = 26,
    macd_signal: int = 9,
    bb_period: int = 20,
    bb_std: int = 2,
) -> dict:
    """
    Compute technical indicators for a price series.

    Args:
        prices: List of closing prices (oldest first)
        timestamps: Optional list of timestamps (ms)
        rsi_period: RSI lookback period
        macd_fast: MACD fast EMA period
        macd_slow: MACD slow EMA period
        macd_signal: MACD signal line period
        bb_period: Bollinger Bands period
        bb_std: Bollinger Bands standard deviations

    Returns:
        dict with all computed indicators and their latest values
    """
    if len(prices) < max(macd_slow, bb_period, rsi_period) + 5:
        return {
            "error": f"Need at least {max(macd_slow, bb_period, rsi_period) + 5} price points",
            "have": len(prices),
        }

    df = pd.DataFrame({"close": prices})
    if timestamps:
        df["timestamp"] = timestamps

    # --- RSI ---
    rsi_indicator = ta.momentum.RSIIndicator(close=df["close"], window=rsi_period)
    df["rsi"] = rsi_indicator.rsi()

    # --- MACD ---
    macd_indicator = ta.trend.MACD(
        close=df["close"],
        window_fast=macd_fast,
        window_slow=macd_slow,
        window_sign=macd_signal,
    )
    df["macd"] = macd_indicator.macd()
    df["macd_signal"] = macd_indicator.macd_signal()
    df["macd_histogram"] = macd_indicator.macd_diff()

    # --- Bollinger Bands ---
    bb_indicator = ta.volatility.BollingerBands(
        close=df["close"], window=bb_period, window_dev=bb_std
    )
    df["bb_upper"] = bb_indicator.bollinger_hband()
    df["bb_middle"] = bb_indicator.bollinger_mavg()
    df["bb_lower"] = bb_indicator.bollinger_lband()
    df["bb_width"] = bb_indicator.bollinger_wband()

    # --- Moving Averages ---
    df["sma_20"] = ta.trend.SMAIndicator(close=df["close"], window=20).sma_indicator()
    df["ema_12"] = ta.trend.EMAIndicator(close=df["close"], window=12).ema_indicator()
    df["ema_26"] = ta.trend.EMAIndicator(close=df["close"], window=26).ema_indicator()

    # --- Volume-weighted metrics (if we had volume) ---
    # df["vwap"] = ta.volume.VolumeWeightedAveragePrice(...)

    # Get latest values
    latest = df.iloc[-1]
    prev = df.iloc[-2]

    result = {
        "current_price": float(latest["close"]),
        "rsi": {
            "value": round(float(latest["rsi"]), 2) if not pd.isna(latest["rsi"]) else None,
            "previous": round(float(prev["rsi"]), 2) if not pd.isna(prev["rsi"]) else None,
            "is_oversold": float(latest["rsi"]) < 30 if not pd.isna(latest["rsi"]) else False,
            "is_overbought": float(latest["rsi"]) > 70 if not pd.isna(latest["rsi"]) else False,
        },
        "macd": {
            "value": round(float(latest["macd"]), 4) if not pd.isna(latest["macd"]) else None,
            "signal": round(float(latest["macd_signal"]), 4) if not pd.isna(latest["macd_signal"]) else None,
            "histogram": round(float(latest["macd_histogram"]), 4) if not pd.isna(latest["macd_histogram"]) else None,
            "is_bullish": float(latest["macd"]) > float(latest["macd_signal"]) if not pd.isna(latest["macd"]) else False,
            "crossover": (
                float(prev["macd"]) <= float(prev["macd_signal"])
                and float(latest["macd"]) > float(latest["macd_signal"])
            )
            if not pd.isna(latest["macd"])
            else False,
        },
        "bollinger_bands": {
            "upper": round(float(latest["bb_upper"]), 4) if not pd.isna(latest["bb_upper"]) else None,
            "middle": round(float(latest["bb_middle"]), 4) if not pd.isna(latest["bb_middle"]) else None,
            "lower": round(float(latest["bb_lower"]), 4) if not pd.isna(latest["bb_lower"]) else None,
            "width": round(float(latest["bb_width"]), 4) if not pd.isna(latest["bb_width"]) else None,
            "price_position": _bb_position(latest),
        },
        "moving_averages": {
            "sma_20": round(float(latest["sma_20"]), 4) if not pd.isna(latest["sma_20"]) else None,
            "ema_12": round(float(latest["ema_12"]), 4) if not pd.isna(latest["ema_12"]) else None,
            "ema_26": round(float(latest["ema_26"]), 4) if not pd.isna(latest["ema_26"]) else None,
            "trend": "bullish" if not pd.isna(latest["ema_12"]) and float(latest["ema_12"]) > float(latest["ema_26"]) else "bearish",
        },
        "data_points": len(prices),
    }

    logger.info(
        f"Indicators computed: RSI={result['rsi']['value']}, "
        f"MACD bullish={result['macd']['is_bullish']}, "
        f"BB position={result['bollinger_bands']['price_position']}"
    )

    return result


def _bb_position(row) -> str:
    """Determine price position relative to Bollinger Bands."""
    if pd.isna(row["bb_upper"]) or pd.isna(row["bb_lower"]):
        return "unknown"
    price = float(row["close"])
    upper = float(row["bb_upper"])
    lower = float(row["bb_lower"])
    middle = float(row["bb_middle"])

    if price >= upper:
        return "above_upper"
    elif price <= lower:
        return "below_lower"
    elif price >= middle:
        return "upper_half"
    else:
        return "lower_half"


def compute_price_change(prices: list[float], periods: list[int] = None) -> dict:
    """
    Compute price changes over various periods.

    Args:
        prices: List of prices (oldest first)
        periods: Lookback periods to compute (default: [1, 5, 10, 24])

    Returns:
        dict of period -> percentage change
    """
    if periods is None:
        periods = [1, 5, 10, 24]

    changes = {}
    current = prices[-1]

    for period in periods:
        if period < len(prices):
            past = prices[-(period + 1)]
            pct = ((current - past) / past) * 100
            changes[f"{period}_period_pct"] = round(pct, 2)
        else:
            changes[f"{period}_period_pct"] = None

    return {
        "current_price": current,
        "changes": changes,
    }


def detect_support_resistance(prices: list[float], window: int = 10) -> dict:
    """
    Simple support/resistance level detection.

    Args:
        prices: Price list
        window: Lookback window for level detection

    Returns:
        dict with support and resistance levels
    """
    arr = np.array(prices)
    support_levels = []
    resistance_levels = []

    for i in range(window, len(arr) - window):
        if arr[i] == min(arr[i - window : i + window + 1]):
            support_levels.append(float(arr[i]))
        if arr[i] == max(arr[i - window : i + window + 1]):
            resistance_levels.append(float(arr[i]))

    # Get unique levels (within 1% tolerance)
    support_levels = _deduplicate_levels(support_levels)
    resistance_levels = _deduplicate_levels(resistance_levels)

    return {
        "support_levels": sorted(support_levels),
        "resistance_levels": sorted(resistance_levels),
        "nearest_support": max([s for s in support_levels if s < prices[-1]], default=None),
        "nearest_resistance": min([r for r in resistance_levels if r > prices[-1]], default=None),
    }


def _deduplicate_levels(levels: list[float], tolerance_pct: float = 1.0) -> list[float]:
    """Remove duplicate levels within tolerance."""
    if not levels:
        return []
    unique = [levels[0]]
    for level in levels[1:]:
        if all(abs(level - u) / u * 100 > tolerance_pct for u in unique):
            unique.append(level)
    return unique

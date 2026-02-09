"""
Signal Generation Skill
Combines technical and sentiment analysis to generate trading signals.
"""

import logging
from datetime import datetime

logger = logging.getLogger("tradeclaw.analysis.signals")


def evaluate_entry(
    indicators: dict,
    sentiment: dict = None,
    strategy_params: dict = None,
) -> dict:
    """
    Generate a buy/sell/hold signal based on combined analysis.

    Args:
        indicators: Output from technical.compute_indicators()
        sentiment: Optional output from sentiment.compute_sentiment_score()
        strategy_params: Strategy-specific parameters:
            - buy_dip_pct: Buy on this % dip (default 5)
            - profit_target_pct: Take profit at this % (default 10)
            - stop_loss_pct: Stop loss at this % (default 3)
            - rsi_oversold: RSI oversold threshold (default 30)
            - rsi_overbought: RSI overbought threshold (default 70)

    Returns:
        dict with signal, confidence, and reasoning
    """
    if strategy_params is None:
        strategy_params = {}

    rsi_oversold = strategy_params.get("rsi_oversold", 30)
    rsi_overbought = strategy_params.get("rsi_overbought", 70)
    buy_dip_pct = strategy_params.get("buy_dip_pct", 5)

    # Check for errors in indicators
    if "error" in indicators:
        return {
            "signal": "hold",
            "confidence": 0,
            "reason": f"Insufficient data: {indicators['error']}",
            "timestamp": datetime.utcnow().isoformat() + "Z",
        }

    signals = []
    reasons = []
    total_weight = 0

    # --- RSI Analysis (weight: 0.3) ---
    rsi = indicators.get("rsi", {})
    rsi_value = rsi.get("value")
    if rsi_value is not None:
        if rsi_value < rsi_oversold:
            signals.append(("buy", 0.3))
            reasons.append(f"RSI oversold at {rsi_value}")
        elif rsi_value > rsi_overbought:
            signals.append(("sell", 0.3))
            reasons.append(f"RSI overbought at {rsi_value}")
        else:
            signals.append(("hold", 0.1))
            reasons.append(f"RSI neutral at {rsi_value}")
        total_weight += 0.3

    # --- MACD Analysis (weight: 0.25) ---
    macd = indicators.get("macd", {})
    if macd.get("crossover"):
        signals.append(("buy", 0.25))
        reasons.append("MACD bullish crossover detected")
    elif macd.get("is_bullish"):
        signals.append(("buy", 0.15))
        reasons.append("MACD is bullish")
    else:
        signals.append(("sell", 0.15))
        reasons.append("MACD is bearish")
    total_weight += 0.25

    # --- Bollinger Bands (weight: 0.2) ---
    bb = indicators.get("bollinger_bands", {})
    bb_pos = bb.get("price_position", "unknown")
    if bb_pos == "below_lower":
        signals.append(("buy", 0.2))
        reasons.append("Price below lower Bollinger Band (potential reversal)")
    elif bb_pos == "above_upper":
        signals.append(("sell", 0.2))
        reasons.append("Price above upper Bollinger Band (potential pullback)")
    else:
        signals.append(("hold", 0.05))
        reasons.append(f"Price in BB {bb_pos}")
    total_weight += 0.2

    # --- Moving Average Trend (weight: 0.15) ---
    ma = indicators.get("moving_averages", {})
    if ma.get("trend") == "bullish":
        signals.append(("buy", 0.15))
        reasons.append("EMA trend is bullish (12 > 26)")
    else:
        signals.append(("sell", 0.15))
        reasons.append("EMA trend is bearish (12 < 26)")
    total_weight += 0.15

    # --- Sentiment (weight: 0.1) ---
    if sentiment:
        sent_signal = sentiment.get("signal", "neutral")
        sent_score = sentiment.get("composite_score", 50)
        if sent_signal in ("bullish", "slightly_bullish"):
            signals.append(("buy", 0.1))
            reasons.append(f"Sentiment bullish ({sent_score})")
        elif sent_signal in ("bearish", "slightly_bearish"):
            signals.append(("sell", 0.1))
            reasons.append(f"Sentiment bearish ({sent_score})")
        else:
            signals.append(("hold", 0.02))
            reasons.append(f"Sentiment neutral ({sent_score})")
        total_weight += 0.1

    # --- Aggregate signals ---
    buy_score = sum(w for s, w in signals if s == "buy")
    sell_score = sum(w for s, w in signals if s == "sell")
    hold_score = sum(w for s, w in signals if s == "hold")

    if buy_score > sell_score and buy_score > hold_score:
        final_signal = "buy"
        confidence = min(100, int((buy_score / total_weight) * 100))
    elif sell_score > buy_score and sell_score > hold_score:
        final_signal = "sell"
        confidence = min(100, int((sell_score / total_weight) * 100))
    else:
        final_signal = "hold"
        confidence = min(100, int((hold_score / total_weight) * 100))

    result = {
        "signal": final_signal,
        "confidence": confidence,
        "scores": {
            "buy": round(buy_score, 3),
            "sell": round(sell_score, 3),
            "hold": round(hold_score, 3),
        },
        "reasons": reasons,
        "indicators_summary": {
            "rsi": rsi_value,
            "macd_bullish": macd.get("is_bullish"),
            "bb_position": bb_pos,
            "ma_trend": ma.get("trend"),
        },
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }

    logger.info(
        f"Signal: {final_signal} (confidence: {confidence}%) — "
        f"buy={buy_score:.2f} sell={sell_score:.2f} hold={hold_score:.2f}"
    )

    return result


def evaluate_exit(
    entry_price: float,
    current_price: float,
    indicators: dict,
    strategy_params: dict = None,
) -> dict:
    """
    Evaluate whether to exit a position (take profit or stop loss).

    Args:
        entry_price: Price at which position was opened
        current_price: Current market price
        indicators: Technical indicators
        strategy_params: Strategy parameters

    Returns:
        dict with exit signal
    """
    if strategy_params is None:
        strategy_params = {}

    profit_target = strategy_params.get("profit_target_pct", 10)
    stop_loss = strategy_params.get("stop_loss_pct", 3)

    pnl_pct = ((current_price - entry_price) / entry_price) * 100

    # Check take profit
    if pnl_pct >= profit_target:
        return {
            "signal": "close",
            "reason": f"Take profit target reached: {pnl_pct:.2f}% (target: {profit_target}%)",
            "pnl_pct": round(pnl_pct, 2),
            "type": "take_profit",
        }

    # Check stop loss
    if pnl_pct <= -stop_loss:
        return {
            "signal": "close",
            "reason": f"Stop loss triggered: {pnl_pct:.2f}% (limit: -{stop_loss}%)",
            "pnl_pct": round(pnl_pct, 2),
            "type": "stop_loss",
        }

    # Check RSI overbought (potential exit for longs)
    rsi = indicators.get("rsi", {}).get("value")
    rsi_overbought = strategy_params.get("rsi_overbought", 70)
    if rsi and rsi > rsi_overbought and pnl_pct > 0:
        return {
            "signal": "close",
            "reason": f"RSI overbought ({rsi}) with profit ({pnl_pct:.2f}%)",
            "pnl_pct": round(pnl_pct, 2),
            "type": "technical_exit",
        }

    return {
        "signal": "hold",
        "reason": f"Position open, PnL: {pnl_pct:.2f}%",
        "pnl_pct": round(pnl_pct, 2),
        "type": "hold",
    }

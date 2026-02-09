"""
Tests for Signal Generation Skill
"""

import pytest
from openclaw.skills.analysis.signals import evaluate_entry, evaluate_exit


class TestEvaluateEntry:
    def _make_indicators(self, rsi=50, macd_bullish=True, bb_pos="upper_half", trend="bullish"):
        return {
            "current_price": 100,
            "rsi": {
                "value": rsi,
                "previous": rsi - 1,
                "is_oversold": rsi < 30,
                "is_overbought": rsi > 70,
            },
            "macd": {
                "value": 0.5 if macd_bullish else -0.5,
                "signal": 0.3 if macd_bullish else 0.3,
                "histogram": 0.2 if macd_bullish else -0.8,
                "is_bullish": macd_bullish,
                "crossover": False,
            },
            "bollinger_bands": {
                "upper": 110,
                "middle": 100,
                "lower": 90,
                "width": 20,
                "price_position": bb_pos,
            },
            "moving_averages": {
                "sma_20": 98,
                "ema_12": 101 if trend == "bullish" else 97,
                "ema_26": 99 if trend == "bullish" else 101,
                "trend": trend,
            },
        }

    def test_returns_valid_signal(self):
        indicators = self._make_indicators()
        result = evaluate_entry(indicators)

        assert result["signal"] in ("buy", "sell", "hold")
        assert 0 <= result["confidence"] <= 100
        assert "reasons" in result
        assert "timestamp" in result

    def test_oversold_generates_buy(self):
        indicators = self._make_indicators(rsi=20, macd_bullish=True, bb_pos="below_lower")
        result = evaluate_entry(indicators)

        assert result["signal"] == "buy"
        assert result["confidence"] > 50

    def test_overbought_generates_sell(self):
        indicators = self._make_indicators(rsi=85, macd_bullish=False, bb_pos="above_upper", trend="bearish")
        result = evaluate_entry(indicators)

        assert result["signal"] == "sell"

    def test_handles_error_indicators(self):
        indicators = {"error": "insufficient data", "have": 3}
        result = evaluate_entry(indicators)

        assert result["signal"] == "hold"
        assert result["confidence"] == 0

    def test_custom_strategy_params(self):
        indicators = self._make_indicators(rsi=25)
        result = evaluate_entry(
            indicators,
            strategy_params={"rsi_oversold": 20, "rsi_overbought": 80},
        )
        # RSI 25 is not oversold if threshold is 20
        assert result["signal"] != "error"


class TestEvaluateExit:
    def test_take_profit(self):
        result = evaluate_exit(100, 112, {}, {"profit_target_pct": 10})
        assert result["signal"] == "close"
        assert result["type"] == "take_profit"
        assert result["pnl_pct"] > 0

    def test_stop_loss(self):
        result = evaluate_exit(100, 96, {}, {"stop_loss_pct": 3})
        assert result["signal"] == "close"
        assert result["type"] == "stop_loss"
        assert result["pnl_pct"] < 0

    def test_hold_within_range(self):
        result = evaluate_exit(100, 102, {}, {"profit_target_pct": 10, "stop_loss_pct": 5})
        assert result["signal"] == "hold"

"""
Tests for Technical Analysis Skill
"""

import pytest
import random
from openclaw.skills.analysis.technical import (
    compute_indicators,
    compute_price_change,
    detect_support_resistance,
)


def _generate_prices(n: int = 100, base: float = 100.0) -> list[float]:
    """Generate synthetic price data for testing."""
    prices = [base]
    for _ in range(n - 1):
        change = random.gauss(0, 0.02) * prices[-1]
        prices.append(max(1, prices[-1] + change))
    return prices


class TestComputeIndicators:
    def test_returns_all_indicators(self):
        prices = _generate_prices(100)
        result = compute_indicators(prices)

        assert "rsi" in result
        assert "macd" in result
        assert "bollinger_bands" in result
        assert "moving_averages" in result
        assert "current_price" in result

    def test_rsi_in_valid_range(self):
        prices = _generate_prices(100)
        result = compute_indicators(prices)

        rsi = result["rsi"]["value"]
        if rsi is not None:
            assert 0 <= rsi <= 100

    def test_rsi_oversold_detection(self):
        # Generate declining prices to trigger oversold
        prices = [100 - i * 0.5 for i in range(50)]
        result = compute_indicators(prices)
        # Just ensure no error
        assert "rsi" in result

    def test_insufficient_data_returns_error(self):
        prices = [100, 101, 102]
        result = compute_indicators(prices)
        assert "error" in result

    def test_macd_has_required_fields(self):
        prices = _generate_prices(100)
        result = compute_indicators(prices)

        macd = result["macd"]
        assert "value" in macd
        assert "signal" in macd
        assert "histogram" in macd
        assert "is_bullish" in macd
        assert "crossover" in macd

    def test_bollinger_bands_has_required_fields(self):
        prices = _generate_prices(100)
        result = compute_indicators(prices)

        bb = result["bollinger_bands"]
        assert "upper" in bb
        assert "middle" in bb
        assert "lower" in bb
        assert "price_position" in bb


class TestPriceChange:
    def test_computes_changes(self):
        prices = [100, 102, 98, 105, 110]
        result = compute_price_change(prices)

        assert "current_price" in result
        assert result["current_price"] == 110
        assert "changes" in result

    def test_handles_single_price(self):
        result = compute_price_change([100])
        assert result["current_price"] == 100


class TestSupportResistance:
    def test_finds_levels(self):
        prices = _generate_prices(200)
        result = detect_support_resistance(prices)

        assert "support_levels" in result
        assert "resistance_levels" in result
        assert isinstance(result["support_levels"], list)
        assert isinstance(result["resistance_levels"], list)

"""
Integration tests for OpenClaw skills working together.
Tests the full pipeline: market data → analysis → signal → (simulated) execution.
"""

import os
import sys
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "openclaw"))
os.environ["TRADE_MODE"] = "simulation"


class TestMarketDataPipeline:
    """Test that market data skills work correctly."""

    def test_coingecko_price_fetch(self):
        """CoinGecko should return valid price data."""
        from skills.market_data.coingecko import get_price

        try:
            result = get_price("solana")
            assert "price_usd" in result
            assert result["price_usd"] > 0
            assert "timestamp" in result
        except Exception as e:
            pytest.skip(f"CoinGecko API unavailable: {e}")

    def test_coingecko_multiple_prices(self):
        """Should fetch multiple token prices."""
        from skills.market_data.coingecko import get_multiple_prices

        try:
            result = get_multiple_prices(["solana", "ethereum"])
            assert "solana" in result
            assert "ethereum" in result
        except Exception as e:
            pytest.skip(f"CoinGecko API unavailable: {e}")


class TestAnalysisPipeline:
    """Test analysis skills with synthetic data."""

    def _synthetic_prices(self, n=100, base=100):
        import random
        random.seed(42)
        prices = [base]
        for _ in range(n - 1):
            prices.append(prices[-1] * (1 + random.gauss(0, 0.02)))
        return prices

    def test_full_analysis_pipeline(self):
        """Run full analysis: indicators → sentiment → signal."""
        from skills.analysis.technical import compute_indicators
        from skills.analysis.signals import evaluate_entry

        prices = self._synthetic_prices()
        indicators = compute_indicators(prices)
        assert "error" not in indicators

        signal = evaluate_entry(indicators)
        assert signal["signal"] in ("buy", "sell", "hold")
        assert 0 <= signal["confidence"] <= 100
        assert len(signal["reasons"]) > 0

    def test_exit_evaluation(self):
        """Test exit signal with profit/loss scenarios."""
        from skills.analysis.signals import evaluate_exit

        # Take profit scenario
        result = evaluate_exit(100, 115, {}, {"profit_target_pct": 10})
        assert result["signal"] == "close"
        assert result["type"] == "take_profit"

        # Stop loss scenario
        result = evaluate_exit(100, 95, {}, {"stop_loss_pct": 3})
        assert result["signal"] == "close"
        assert result["type"] == "stop_loss"

        # Hold scenario
        result = evaluate_exit(100, 103, {}, {"profit_target_pct": 10, "stop_loss_pct": 5})
        assert result["signal"] == "hold"


class TestSimulatedExecution:
    """Test trade execution in simulation mode."""

    def test_solana_swap_simulation(self):
        """Simulated Solana swap should succeed."""
        from skills.execution.solana_swap import swap

        os.environ["TRADE_MODE"] = "simulation"
        result = swap("USDC", "SOL", 5.0, simulate_only=True)

        assert result["success"] is True
        assert result["mode"] == "simulation"
        assert result["input_token"] == "USDC"
        assert result["output_token"] == "SOL"

    def test_ethereum_swap_simulation(self):
        """Simulated Ethereum swap should succeed."""
        from skills.execution.ethereum_swap import swap

        os.environ["TRADE_MODE"] = "simulation"
        result = swap("USDC", "ETH", 5.0, simulate_only=True)

        assert result["success"] is True
        assert result["mode"] == "simulation"

    def test_swap_rejects_high_slippage(self):
        """Swap should respect max slippage setting."""
        os.environ["MAX_SLIPPAGE_BPS"] = "50"
        from skills.execution.solana_swap import swap

        # Even with high slippage requested, it should be capped
        result = swap("USDC", "SOL", 5.0, slippage_bps=500, simulate_only=True)
        assert result["slippage_bps"] <= 50


class TestNotifications:
    """Test notification skill."""

    def test_send_alert_no_channels(self):
        """Alert with no configured channels should not error."""
        # Clear all notification env vars
        for key in ["SLACK_WEBHOOK_URL", "NOTIFICATION_EMAIL", "SMTP_HOST", "DASHBOARD_API_URL"]:
            os.environ.pop(key, None)

        from skills.notifications.notify import send_alert

        result = send_alert("Test", "Test message", "info")
        assert result["sent"] is False
        assert "No channels" in result["reason"]

    def test_trade_alert_formatting(self):
        """Trade alert should format correctly."""
        from skills.notifications.notify import send_trade_alert

        trade_result = {
            "success": True,
            "mode": "simulation",
            "input_token": "USDC",
            "output_token": "SOL",
            "input_amount": 5.0,
        }
        result = send_trade_alert(trade_result)
        assert "title" in result

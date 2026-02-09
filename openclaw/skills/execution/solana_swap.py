"""
Solana Swap Execution Skill
Executes token swaps on Solana via Jupiter DEX aggregator.

⚠️ WARNING: This skill can execute REAL trades with REAL funds.
Always test in simulation mode first.
"""

import os
import json
import logging
import time
from typing import Optional

import requests
from solders.keypair import Keypair
from solders.transaction import VersionedTransaction
from solders.commitment_config import CommitmentLevel
from solana.rpc.api import Client as SolanaClient
import base58

logger = logging.getLogger("tradeclaw.execution.solana_swap")

# Jupiter API endpoints
JUPITER_QUOTE_API = "https://quote-api.jup.ag/v6/quote"
JUPITER_SWAP_API = "https://quote-api.jup.ag/v6/swap"

# Well-known token mints
TOKENS = {
    "SOL": "So11111111111111111111111111111111111111112",
    "USDC": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "USDT": "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    "JUP": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    "BONK": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
}


def _get_keypair() -> Keypair:
    """
    Load Solana keypair from environment.
    Supports base58-encoded private key or JSON byte array.
    """
    private_key = os.getenv("SOLANA_PRIVATE_KEY", "")
    if not private_key:
        raise ValueError(
            "SOLANA_PRIVATE_KEY not set. "
            "Set it in your .env file to execute trades."
        )

    try:
        # Try base58 format first
        key_bytes = base58.b58decode(private_key)
        return Keypair.from_bytes(key_bytes)
    except Exception:
        pass

    try:
        # Try JSON byte array format [1, 2, 3, ...]
        key_list = json.loads(private_key)
        return Keypair.from_bytes(bytes(key_list))
    except Exception:
        raise ValueError(
            "Invalid SOLANA_PRIVATE_KEY format. "
            "Use base58-encoded string or JSON byte array."
        )


def _get_rpc_client() -> SolanaClient:
    """Get Solana RPC client based on trade mode."""
    trade_mode = os.getenv("TRADE_MODE", "simulation")
    if trade_mode == "live":
        rpc_url = os.getenv("SOLANA_MAINNET_RPC_URL", "https://api.mainnet-beta.solana.com")
    else:
        rpc_url = os.getenv("SOLANA_RPC_URL", "https://api.devnet.solana.com")
    return SolanaClient(rpc_url)


def _resolve_mint(token: str) -> str:
    """Resolve token symbol to mint address."""
    if len(token) > 20:
        return token  # Already a mint address
    return TOKENS.get(token.upper(), token)


def get_quote(
    input_token: str,
    output_token: str,
    amount_lamports: int,
    slippage_bps: int = 50,
) -> dict:
    """
    Get a swap quote from Jupiter.

    Args:
        input_token: Input token symbol or mint address
        output_token: Output token symbol or mint address
        amount_lamports: Amount in smallest unit (lamports/base units)
        slippage_bps: Slippage tolerance in basis points (50 = 0.5%)

    Returns:
        dict with quote data including expected output and price impact
    """
    input_mint = _resolve_mint(input_token)
    output_mint = _resolve_mint(output_token)

    params = {
        "inputMint": input_mint,
        "outputMint": output_mint,
        "amount": str(amount_lamports),
        "slippageBps": slippage_bps,
        "onlyDirectRoutes": "false",
    }

    response = requests.get(JUPITER_QUOTE_API, params=params, timeout=30)
    response.raise_for_status()
    quote = response.json()

    return {
        "input_mint": input_mint,
        "output_mint": output_mint,
        "input_amount": amount_lamports,
        "output_amount": int(quote.get("outAmount", 0)),
        "price_impact_pct": float(quote.get("priceImpactPct", 0)),
        "slippage_bps": slippage_bps,
        "route_plan": quote.get("routePlan", []),
        "raw_quote": quote,
    }


def swap(
    input_token: str,
    output_token: str,
    amount: float,
    slippage_bps: int = None,
    simulate_only: bool = None,
) -> dict:
    """
    Execute a token swap on Solana via Jupiter DEX.

    Args:
        input_token: Token to sell (symbol or mint)
        output_token: Token to buy (symbol or mint)
        amount: Amount to swap in token units (e.g., 1.0 SOL, 5.0 USDC)
        slippage_bps: Slippage in basis points (default from env MAX_SLIPPAGE_BPS)
        simulate_only: Force simulation mode (default: use TRADE_MODE env)

    Returns:
        dict with transaction result
    """
    trade_mode = os.getenv("TRADE_MODE", "simulation")
    if simulate_only is None:
        simulate_only = trade_mode != "live"

    max_slippage = int(os.getenv("MAX_SLIPPAGE_BPS", "100"))
    if slippage_bps is None:
        slippage_bps = min(50, max_slippage)
    slippage_bps = min(slippage_bps, max_slippage)

    # --- Safety checks ---
    max_trade_usd = float(os.getenv("MAX_TRADE_SIZE_USD", "50"))

    logger.info(
        f"{'[SIMULATION]' if simulate_only else '[LIVE]'} "
        f"Swap: {amount} {input_token} → {output_token} "
        f"(slippage: {slippage_bps}bps)"
    )

    # Convert amount to lamports/base units
    input_mint = _resolve_mint(input_token)
    decimals = 9 if input_mint == TOKENS["SOL"] else 6  # SOL=9, USDC/USDT=6
    amount_lamports = int(amount * (10 ** decimals))

    # Get quote
    quote = get_quote(input_token, output_token, amount_lamports, slippage_bps)

    # Check price impact
    if quote["price_impact_pct"] > 1.0:
        logger.warning(f"High price impact: {quote['price_impact_pct']}%")
        if quote["price_impact_pct"] > 5.0:
            return {
                "success": False,
                "error": f"Price impact too high: {quote['price_impact_pct']}%",
                "quote": quote,
            }

    if simulate_only:
        return {
            "success": True,
            "mode": "simulation",
            "input_token": input_token,
            "output_token": output_token,
            "input_amount": amount,
            "expected_output": quote["output_amount"] / (10 ** (9 if _resolve_mint(output_token) == TOKENS["SOL"] else 6)),
            "price_impact_pct": quote["price_impact_pct"],
            "slippage_bps": slippage_bps,
            "message": "Simulation complete. Set TRADE_MODE=live to execute real trades.",
        }

    # --- Execute real swap ---
    logger.warning(
        "⚠️ EXECUTING REAL TRADE on Solana mainnet! "
        f"Swapping {amount} {input_token} → {output_token}"
    )

    try:
        keypair = _get_keypair()
        wallet_address = str(keypair.pubkey())

        # Get swap transaction from Jupiter
        swap_payload = {
            "quoteResponse": quote["raw_quote"],
            "userPublicKey": wallet_address,
            "wrapAndUnwrapSol": True,
            "dynamicComputeUnitLimit": True,
            "prioritizationFeeLamports": "auto",
        }

        swap_response = requests.post(
            JUPITER_SWAP_API, json=swap_payload, timeout=30
        )
        swap_response.raise_for_status()
        swap_data = swap_response.json()

        # Deserialize and sign transaction
        swap_tx_bytes = base58.b58decode(swap_data["swapTransaction"])
        transaction = VersionedTransaction.from_bytes(swap_tx_bytes)

        # Sign with our keypair
        signed_tx = VersionedTransaction(transaction.message, [keypair])

        # Send transaction
        client = _get_rpc_client()
        tx_sig = client.send_transaction(signed_tx).value

        logger.info(f"Transaction sent: {tx_sig}")

        # Wait for confirmation
        confirmed = _wait_for_confirmation(client, str(tx_sig))

        return {
            "success": confirmed,
            "mode": "live",
            "transaction_signature": str(tx_sig),
            "explorer_url": f"https://solscan.io/tx/{tx_sig}",
            "input_token": input_token,
            "output_token": output_token,
            "input_amount": amount,
            "expected_output": quote["output_amount"] / (10 ** (9 if _resolve_mint(output_token) == TOKENS["SOL"] else 6)),
            "price_impact_pct": quote["price_impact_pct"],
            "slippage_bps": slippage_bps,
        }

    except ValueError as e:
        return {"success": False, "error": str(e)}
    except Exception as e:
        logger.error(f"Swap execution failed: {e}")
        return {"success": False, "error": str(e)}


def _wait_for_confirmation(client: SolanaClient, signature: str, timeout: int = 60) -> bool:
    """Wait for transaction confirmation."""
    start = time.time()
    while time.time() - start < timeout:
        try:
            resp = client.get_signature_statuses([signature])
            statuses = resp.value
            if statuses and statuses[0]:
                status = statuses[0]
                if status.err:
                    logger.error(f"Transaction failed: {status.err}")
                    return False
                if status.confirmation_status:
                    logger.info(f"Transaction confirmed: {status.confirmation_status}")
                    return True
        except Exception as e:
            logger.warning(f"Error checking status: {e}")
        time.sleep(2)

    logger.warning("Transaction confirmation timeout")
    return False

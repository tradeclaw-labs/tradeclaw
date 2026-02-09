"""
Helius RPC Market Data Skill
Fetches Solana on-chain data via Helius enhanced RPCs.
"""

import os
import logging
from typing import Optional

import requests

logger = logging.getLogger("tradeclaw.market_data.helius")


def _get_helius_url(path: str = "") -> str:
    """Build Helius API URL with API key."""
    api_key = os.getenv("HELIUS_API_KEY", "")
    base = os.getenv("SOLANA_RPC_URL", "https://api.devnet.solana.com")
    if api_key:
        return f"https://api.helius.xyz/v0{path}?api-key={api_key}"
    return base


def _get_rpc_url() -> str:
    """Get the RPC URL (Helius or fallback)."""
    api_key = os.getenv("HELIUS_API_KEY", "")
    if api_key:
        return f"https://mainnet.helius-rpc.com/?api-key={api_key}"
    return os.getenv("SOLANA_RPC_URL", "https://api.devnet.solana.com")


def get_token_info(mint_address: str) -> dict:
    """
    Fetch detailed token information from Solana via Helius.

    Args:
        mint_address: SPL token mint address

    Returns:
        dict with token metadata and supply info
    """
    api_key = os.getenv("HELIUS_API_KEY", "")

    if api_key:
        # Use Helius DAS API for enhanced data
        url = f"https://mainnet.helius-rpc.com/?api-key={api_key}"
        payload = {
            "jsonrpc": "2.0",
            "id": "tradeclaw",
            "method": "getAsset",
            "params": {"id": mint_address},
        }
        try:
            response = requests.post(url, json=payload, timeout=30)
            response.raise_for_status()
            data = response.json()
            result = data.get("result", {})
            return {
                "mint": mint_address,
                "name": result.get("content", {}).get("metadata", {}).get("name", "Unknown"),
                "symbol": result.get("content", {}).get("metadata", {}).get("symbol", ""),
                "decimals": result.get("token_info", {}).get("decimals", 9),
                "supply": result.get("token_info", {}).get("supply", 0),
                "price_usd": result.get("token_info", {}).get("price_info", {}).get("price_per_token", 0),
                "source": "helius",
            }
        except Exception as e:
            logger.warning(f"Helius DAS API error: {e}, falling back to standard RPC")

    # Fallback: standard Solana RPC
    return _get_token_info_rpc(mint_address)


def _get_token_info_rpc(mint_address: str) -> dict:
    """Fallback: fetch token info via standard Solana RPC."""
    rpc_url = os.getenv("SOLANA_RPC_URL", "https://api.devnet.solana.com")
    payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getAccountInfo",
        "params": [mint_address, {"encoding": "jsonParsed"}],
    }

    try:
        response = requests.post(rpc_url, json=payload, timeout=30)
        response.raise_for_status()
        data = response.json()
        account = data.get("result", {}).get("value", {})
        parsed = account.get("data", {}).get("parsed", {}).get("info", {})
        return {
            "mint": mint_address,
            "decimals": parsed.get("decimals", 9),
            "supply": int(parsed.get("supply", "0")),
            "is_initialized": parsed.get("isInitialized", False),
            "source": "rpc",
        }
    except Exception as e:
        logger.error(f"RPC error fetching token info: {e}")
        return {"mint": mint_address, "error": str(e)}


def get_token_holders(mint_address: str, limit: int = 20) -> dict:
    """
    Fetch top token holders via Helius.

    Args:
        mint_address: SPL token mint address
        limit: Number of top holders to return

    Returns:
        dict with holder list
    """
    api_key = os.getenv("HELIUS_API_KEY", "")
    if not api_key:
        return {"error": "Helius API key required for holder data"}

    url = f"https://mainnet.helius-rpc.com/?api-key={api_key}"
    payload = {
        "jsonrpc": "2.0",
        "id": "tradeclaw",
        "method": "getTokenLargestAccounts",
        "params": [mint_address],
    }

    try:
        response = requests.post(url, json=payload, timeout=30)
        response.raise_for_status()
        data = response.json()
        accounts = data.get("result", {}).get("value", [])[:limit]
        return {
            "mint": mint_address,
            "holders": [
                {
                    "address": a.get("address", ""),
                    "amount": a.get("amount", "0"),
                    "ui_amount": a.get("uiAmount", 0),
                }
                for a in accounts
            ],
        }
    except Exception as e:
        logger.error(f"Error fetching holders: {e}")
        return {"mint": mint_address, "error": str(e)}


def get_recent_transactions(address: str, limit: int = 10) -> list[dict]:
    """
    Fetch recent transactions for an address.

    Args:
        address: Solana address
        limit: Number of transactions

    Returns:
        list of transaction summaries
    """
    rpc_url = _get_rpc_url()
    payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getSignaturesForAddress",
        "params": [address, {"limit": limit}],
    }

    try:
        response = requests.post(rpc_url, json=payload, timeout=30)
        response.raise_for_status()
        data = response.json()
        signatures = data.get("result", [])
        return [
            {
                "signature": s.get("signature", ""),
                "slot": s.get("slot", 0),
                "block_time": s.get("blockTime"),
                "err": s.get("err"),
                "memo": s.get("memo"),
            }
            for s in signatures
        ]
    except Exception as e:
        logger.error(f"Error fetching transactions: {e}")
        return []

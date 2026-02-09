"""
Alchemy RPC Market Data Skill
Fetches Ethereum on-chain data via Alchemy enhanced RPCs.
"""

import os
import logging
from typing import Optional

import requests

logger = logging.getLogger("tradeclaw.market_data.alchemy")

# Standard ERC-20 ABI fragment for balanceOf and decimals
ERC20_ABI_FRAGMENT = [
    {
        "constant": True,
        "inputs": [{"name": "_owner", "type": "address"}],
        "name": "balanceOf",
        "outputs": [{"name": "balance", "type": "uint256"}],
        "type": "function",
    },
    {
        "constant": True,
        "inputs": [],
        "name": "decimals",
        "outputs": [{"name": "", "type": "uint8"}],
        "type": "function",
    },
]


def _get_alchemy_url() -> str:
    """Build Alchemy RPC URL."""
    api_key = os.getenv("ALCHEMY_API_KEY", "demo")
    trade_mode = os.getenv("TRADE_MODE", "simulation")
    if trade_mode == "live":
        return os.getenv(
            "ETHEREUM_MAINNET_RPC_URL",
            f"https://eth-mainnet.g.alchemy.com/v2/{api_key}",
        )
    return os.getenv(
        "ETHEREUM_RPC_URL",
        f"https://eth-sepolia.g.alchemy.com/v2/{api_key}",
    )


def _rpc_call(method: str, params: list) -> dict:
    """Make a JSON-RPC call to Alchemy."""
    url = _get_alchemy_url()
    payload = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": method,
        "params": params,
    }
    response = requests.post(url, json=payload, timeout=30)
    response.raise_for_status()
    data = response.json()
    if "error" in data:
        raise Exception(f"RPC error: {data['error']}")
    return data.get("result")


def get_token_info(token_address: str) -> dict:
    """
    Fetch ERC-20 token information via Alchemy.

    Args:
        token_address: Ethereum token contract address

    Returns:
        dict with token metadata
    """
    api_key = os.getenv("ALCHEMY_API_KEY", "")
    trade_mode = os.getenv("TRADE_MODE", "simulation")

    if api_key and api_key != "demo":
        # Use Alchemy Token API
        network = "eth-mainnet" if trade_mode == "live" else "eth-sepolia"
        url = f"https://{network}.g.alchemy.com/v2/{api_key}"
        payload = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "alchemy_getTokenMetadata",
            "params": [token_address],
        }
        try:
            response = requests.post(url, json=payload, timeout=30)
            response.raise_for_status()
            data = response.json()
            meta = data.get("result", {})
            return {
                "address": token_address,
                "name": meta.get("name", "Unknown"),
                "symbol": meta.get("symbol", ""),
                "decimals": meta.get("decimals", 18),
                "logo": meta.get("logo"),
                "source": "alchemy",
            }
        except Exception as e:
            logger.warning(f"Alchemy token API error: {e}")

    # Fallback: basic contract calls
    return {
        "address": token_address,
        "source": "rpc_fallback",
        "note": "Set ALCHEMY_API_KEY for full metadata",
    }


def get_eth_balance(address: str) -> dict:
    """
    Get ETH balance for an address.

    Args:
        address: Ethereum address

    Returns:
        dict with balance in ETH and wei
    """
    try:
        result = _rpc_call("eth_getBalance", [address, "latest"])
        balance_wei = int(result, 16)
        balance_eth = balance_wei / 1e18
        return {
            "address": address,
            "balance_wei": balance_wei,
            "balance_eth": round(balance_eth, 8),
        }
    except Exception as e:
        logger.error(f"Error fetching ETH balance: {e}")
        return {"address": address, "error": str(e)}


def get_token_balance(token_address: str, wallet_address: str) -> dict:
    """
    Get ERC-20 token balance for a wallet.

    Args:
        token_address: ERC-20 contract address
        wallet_address: Wallet to check balance for

    Returns:
        dict with token balance
    """
    # Encode balanceOf(address) call
    # Function selector for balanceOf(address) = 0x70a08231
    padded_address = wallet_address[2:].lower().zfill(64)
    data = f"0x70a08231{padded_address}"

    try:
        result = _rpc_call("eth_call", [{"to": token_address, "data": data}, "latest"])
        balance_raw = int(result, 16)
        return {
            "token_address": token_address,
            "wallet_address": wallet_address,
            "balance_raw": balance_raw,
        }
    except Exception as e:
        logger.error(f"Error fetching token balance: {e}")
        return {"error": str(e)}


def get_gas_price() -> dict:
    """
    Get current gas price and estimates.

    Returns:
        dict with gas price in gwei and estimated costs
    """
    try:
        result = _rpc_call("eth_gasPrice", [])
        gas_wei = int(result, 16)
        gas_gwei = gas_wei / 1e9

        # Estimate swap cost (typical Uniswap swap ~150k gas)
        estimated_swap_cost_eth = (gas_wei * 150_000) / 1e18

        return {
            "gas_gwei": round(gas_gwei, 2),
            "gas_wei": gas_wei,
            "estimated_swap_cost_eth": round(estimated_swap_cost_eth, 6),
            "is_high": gas_gwei > 50,
        }
    except Exception as e:
        logger.error(f"Error fetching gas price: {e}")
        return {"error": str(e)}


def get_block_number() -> int:
    """Get the current block number."""
    try:
        result = _rpc_call("eth_blockNumber", [])
        return int(result, 16)
    except Exception as e:
        logger.error(f"Error fetching block number: {e}")
        return 0

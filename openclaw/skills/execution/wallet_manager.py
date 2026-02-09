"""
Wallet Manager Skill
Manages wallets for Solana and Ethereum, supporting mnemonic-based and
private key-based wallet access.

⚠️ SECURITY: Never log or expose private keys. All sensitive data
is loaded from environment variables only.
"""

import os
import json
import logging
from typing import Optional

import requests
from solders.keypair import Keypair
from solana.rpc.api import Client as SolanaClient
from web3 import Web3
from eth_account import Account
import base58

logger = logging.getLogger("tradeclaw.execution.wallet_manager")


# ─── Solana Wallet ─────────────────────────────────────────────────

def get_solana_wallet_address() -> str:
    """Get the Solana wallet address (without exposing the key)."""
    private_key = os.getenv("SOLANA_PRIVATE_KEY", "")
    if not private_key:
        return "No SOLANA_PRIVATE_KEY configured"
    try:
        key_bytes = base58.b58decode(private_key)
        keypair = Keypair.from_bytes(key_bytes)
        return str(keypair.pubkey())
    except Exception:
        try:
            key_list = json.loads(private_key)
            keypair = Keypair.from_bytes(bytes(key_list))
            return str(keypair.pubkey())
        except Exception:
            return "Invalid key format"


def get_solana_balance(address: str = None) -> dict:
    """
    Get SOL and SPL token balances for a wallet.

    Args:
        address: Solana wallet address (default: configured wallet)

    Returns:
        dict with SOL balance and token accounts
    """
    if address is None:
        address = get_solana_wallet_address()
        if address.startswith("No ") or address.startswith("Invalid"):
            return {"error": address}

    trade_mode = os.getenv("TRADE_MODE", "simulation")
    if trade_mode == "live":
        rpc_url = os.getenv("SOLANA_MAINNET_RPC_URL", "https://api.mainnet-beta.solana.com")
    else:
        rpc_url = os.getenv("SOLANA_RPC_URL", "https://api.devnet.solana.com")

    client = SolanaClient(rpc_url)

    try:
        # Get SOL balance
        sol_resp = client.get_balance(address)
        sol_lamports = sol_resp.value
        sol_balance = sol_lamports / 1e9

        # Get SPL token accounts
        token_accounts = []
        try:
            payload = {
                "jsonrpc": "2.0",
                "id": 1,
                "method": "getTokenAccountsByOwner",
                "params": [
                    address,
                    {"programId": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"},
                    {"encoding": "jsonParsed"},
                ],
            }
            resp = requests.post(rpc_url, json=payload, timeout=30)
            data = resp.json()
            accounts = data.get("result", {}).get("value", [])

            for acc in accounts:
                info = acc.get("account", {}).get("data", {}).get("parsed", {}).get("info", {})
                token_amount = info.get("tokenAmount", {})
                if float(token_amount.get("uiAmount", 0)) > 0:
                    token_accounts.append({
                        "mint": info.get("mint", ""),
                        "balance": float(token_amount.get("uiAmount", 0)),
                        "decimals": token_amount.get("decimals", 0),
                    })
        except Exception as e:
            logger.warning(f"Error fetching token accounts: {e}")

        return {
            "address": address,
            "sol_balance": round(sol_balance, 9),
            "sol_lamports": sol_lamports,
            "token_accounts": token_accounts,
            "network": "mainnet" if trade_mode == "live" else "devnet",
        }

    except Exception as e:
        logger.error(f"Error fetching Solana balance: {e}")
        return {"address": address, "error": str(e)}


# ─── Ethereum Wallet ───────────────────────────────────────────────

def get_eth_wallet_address() -> str:
    """Get the Ethereum wallet address."""
    private_key = os.getenv("ETHEREUM_PRIVATE_KEY", "")
    if not private_key:
        return "No ETHEREUM_PRIVATE_KEY configured"
    try:
        if not private_key.startswith("0x"):
            private_key = "0x" + private_key
        account = Account.from_key(private_key)
        return account.address
    except Exception:
        return "Invalid key format"


def get_eth_balance(address: str = None) -> dict:
    """
    Get ETH and ERC-20 token balances for a wallet.

    Args:
        address: Ethereum wallet address (default: configured wallet)

    Returns:
        dict with ETH balance and token balances
    """
    if address is None:
        address = get_eth_wallet_address()
        if address.startswith("No ") or address.startswith("Invalid"):
            return {"error": address}

    trade_mode = os.getenv("TRADE_MODE", "simulation")
    if trade_mode == "live":
        rpc_url = os.getenv("ETHEREUM_MAINNET_RPC_URL", "")
    else:
        rpc_url = os.getenv("ETHEREUM_RPC_URL", "https://eth-sepolia.g.alchemy.com/v2/demo")

    w3 = Web3(Web3.HTTPProvider(rpc_url))

    try:
        # Get ETH balance
        balance_wei = w3.eth.get_balance(Web3.to_checksum_address(address))
        balance_eth = balance_wei / 1e18

        # Check common ERC-20 tokens
        token_balances = []
        common_tokens = {
            "USDC": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
            "USDT": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
            "DAI": "0x6B175474E89094C44Da98b954EedeAC495271d0F",
        }

        if trade_mode != "live":
            common_tokens = {
                "USDC": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
            }

        for symbol, token_addr in common_tokens.items():
            try:
                # balanceOf(address) selector = 0x70a08231
                padded = address[2:].lower().zfill(64)
                data = f"0x70a08231{padded}"
                result = w3.eth.call({
                    "to": Web3.to_checksum_address(token_addr),
                    "data": data,
                })
                balance = int(result.hex(), 16)
                if balance > 0:
                    decimals = 6 if symbol in ("USDC", "USDT") else 18
                    token_balances.append({
                        "symbol": symbol,
                        "address": token_addr,
                        "balance": balance / (10 ** decimals),
                        "balance_raw": balance,
                    })
            except Exception:
                continue

        return {
            "address": address,
            "eth_balance": round(balance_eth, 8),
            "eth_balance_wei": balance_wei,
            "token_balances": token_balances,
            "network": "mainnet" if trade_mode == "live" else "sepolia",
        }

    except Exception as e:
        logger.error(f"Error fetching ETH balance: {e}")
        return {"address": address, "error": str(e)}


# ─── Multi-chain Summary ──────────────────────────────────────────

def get_portfolio_summary() -> dict:
    """
    Get a summary of all wallet balances across chains.

    Returns:
        dict with combined portfolio data
    """
    sol_data = get_solana_balance()
    eth_data = get_eth_balance()

    return {
        "solana": sol_data,
        "ethereum": eth_data,
        "timestamp": __import__("datetime").datetime.utcnow().isoformat() + "Z",
    }

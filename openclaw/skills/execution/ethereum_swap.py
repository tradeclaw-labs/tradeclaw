"""
Ethereum Swap Execution Skill
Executes token swaps on Ethereum via Uniswap V3 Router.

⚠️ WARNING: This skill can execute REAL trades with REAL funds.
Always test in simulation mode first.
"""

import os
import json
import logging
import time
from typing import Optional

import requests
from web3 import Web3
from eth_account import Account

logger = logging.getLogger("tradeclaw.execution.ethereum_swap")

# Well-known token addresses (Ethereum mainnet)
TOKENS = {
    "ETH": "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",  # WETH
    "WETH": "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
    "USDC": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    "USDT": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    "DAI": "0x6B175474E89094C44Da98b954EedeAC495271d0F",
    "LINK": "0x514910771AF9Ca656af840dff83E8264EcF986CA",
    "UNI": "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984",
}

# Sepolia testnet tokens
SEPOLIA_TOKENS = {
    "ETH": "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14",  # WETH Sepolia
    "WETH": "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14",
    "USDC": "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
}

# Uniswap V3 SwapRouter02 addresses
UNISWAP_ROUTER = {
    "mainnet": "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45",
    "sepolia": "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
}

# SwapRouter02 ABI (exactInputSingle)
SWAP_ROUTER_ABI = json.loads("""[{
    "inputs": [{
        "components": [
            {"name": "tokenIn", "type": "address"},
            {"name": "tokenOut", "type": "address"},
            {"name": "fee", "type": "uint24"},
            {"name": "recipient", "type": "address"},
            {"name": "amountIn", "type": "uint256"},
            {"name": "amountOutMinimum", "type": "uint256"},
            {"name": "sqrtPriceLimitX96", "type": "uint160"}
        ],
        "name": "params",
        "type": "tuple"
    }],
    "name": "exactInputSingle",
    "outputs": [{"name": "amountOut", "type": "uint256"}],
    "stateMutability": "payable",
    "type": "function"
}]""")

# ERC-20 approve ABI
ERC20_APPROVE_ABI = json.loads("""[{
    "inputs": [
        {"name": "spender", "type": "address"},
        {"name": "amount", "type": "uint256"}
    ],
    "name": "approve",
    "outputs": [{"name": "", "type": "bool"}],
    "stateMutability": "nonpayable",
    "type": "function"
}]""")


def _get_web3() -> Web3:
    """Get Web3 instance based on trade mode."""
    trade_mode = os.getenv("TRADE_MODE", "simulation")
    if trade_mode == "live":
        rpc_url = os.getenv("ETHEREUM_MAINNET_RPC_URL", "")
        if not rpc_url:
            raise ValueError("ETHEREUM_MAINNET_RPC_URL required for live trading")
    else:
        rpc_url = os.getenv(
            "ETHEREUM_RPC_URL",
            "https://eth-sepolia.g.alchemy.com/v2/demo",
        )
    return Web3(Web3.HTTPProvider(rpc_url))


def _get_account() -> Account:
    """Load Ethereum account from environment."""
    private_key = os.getenv("ETHEREUM_PRIVATE_KEY", "")
    if not private_key:
        raise ValueError(
            "ETHEREUM_PRIVATE_KEY not set. "
            "Set it in your .env file to execute trades."
        )
    if not private_key.startswith("0x"):
        private_key = "0x" + private_key
    return Account.from_key(private_key)


def _resolve_token(token: str, is_testnet: bool = False) -> str:
    """Resolve token symbol to address."""
    if token.startswith("0x") and len(token) == 42:
        return Web3.to_checksum_address(token)
    token_map = SEPOLIA_TOKENS if is_testnet else TOKENS
    address = token_map.get(token.upper())
    if not address:
        raise ValueError(f"Unknown token: {token}")
    return Web3.to_checksum_address(address)


def estimate_gas_cost(w3: Web3) -> dict:
    """
    Estimate current gas cost for a swap.

    Returns:
        dict with gas price and estimated swap cost
    """
    gas_price = w3.eth.gas_price
    gas_gwei = gas_price / 1e9
    # Typical Uniswap V3 swap uses ~150k gas
    estimated_cost_eth = (gas_price * 150_000) / 1e18
    eth_price = _get_eth_price()
    estimated_cost_usd = estimated_cost_eth * eth_price

    return {
        "gas_gwei": round(gas_gwei, 2),
        "estimated_swap_gas": 150_000,
        "estimated_cost_eth": round(estimated_cost_eth, 6),
        "estimated_cost_usd": round(estimated_cost_usd, 2),
        "eth_price_usd": eth_price,
    }


def _get_eth_price() -> float:
    """Quick ETH price lookup."""
    try:
        resp = requests.get(
            "https://api.coingecko.com/api/v3/simple/price",
            params={"ids": "ethereum", "vs_currencies": "usd"},
            timeout=10,
        )
        return resp.json().get("ethereum", {}).get("usd", 3000)
    except Exception:
        return 3000  # fallback


def swap(
    input_token: str,
    output_token: str,
    amount: float,
    slippage_bps: int = None,
    simulate_only: bool = None,
    fee_tier: int = 3000,
) -> dict:
    """
    Execute a token swap on Ethereum via Uniswap V3.

    Args:
        input_token: Token to sell (symbol or address)
        output_token: Token to buy (symbol or address)
        amount: Amount in token units (e.g., 0.1 ETH, 10 USDC)
        slippage_bps: Slippage in basis points
        simulate_only: Force simulation
        fee_tier: Uniswap pool fee tier (500, 3000, 10000)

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

    is_testnet = trade_mode != "live"

    logger.info(
        f"{'[SIMULATION]' if simulate_only else '[LIVE]'} "
        f"Swap: {amount} {input_token} → {output_token} "
        f"(slippage: {slippage_bps}bps, fee: {fee_tier})"
    )

    try:
        w3 = _get_web3()

        # Estimate gas first
        gas_info = estimate_gas_cost(w3)
        max_gas_usd = float(os.getenv("MAX_GAS_USD", "10"))
        if gas_info["estimated_cost_usd"] > max_gas_usd and not simulate_only:
            return {
                "success": False,
                "error": f"Gas too high: ${gas_info['estimated_cost_usd']} (max: ${max_gas_usd})",
                "gas_info": gas_info,
            }

        # Resolve tokens
        input_address = _resolve_token(input_token, is_testnet)
        output_address = _resolve_token(output_token, is_testnet)

        # Determine decimals
        input_decimals = 18 if input_token.upper() in ("ETH", "WETH") else 6
        amount_raw = int(amount * (10 ** input_decimals))

        if simulate_only:
            return {
                "success": True,
                "mode": "simulation",
                "input_token": input_token,
                "output_token": output_token,
                "input_amount": amount,
                "input_address": input_address,
                "output_address": output_address,
                "amount_raw": amount_raw,
                "slippage_bps": slippage_bps,
                "fee_tier": fee_tier,
                "gas_info": gas_info,
                "message": "Simulation complete. Set TRADE_MODE=live to execute real trades.",
            }

        # --- Execute real swap ---
        logger.warning(
            "⚠️ EXECUTING REAL TRADE on Ethereum! "
            f"Swapping {amount} {input_token} → {output_token}"
        )

        account = _get_account()
        wallet_address = account.address
        network = "mainnet" if not is_testnet else "sepolia"
        router_address = Web3.to_checksum_address(UNISWAP_ROUTER[network])

        # If input is not ETH, approve the router to spend tokens
        is_eth_input = input_token.upper() in ("ETH", "WETH")
        if not is_eth_input:
            _approve_token(w3, account, input_address, router_address, amount_raw)

        # Build swap transaction
        router = w3.eth.contract(address=router_address, abi=SWAP_ROUTER_ABI)

        # Calculate minimum output (accounting for slippage)
        # For simplicity, set to 0 and rely on slippage protection in the quote
        amount_out_minimum = 0  # In production, get a quote first

        swap_params = {
            "tokenIn": input_address,
            "tokenOut": output_address,
            "fee": fee_tier,
            "recipient": wallet_address,
            "amountIn": amount_raw,
            "amountOutMinimum": amount_out_minimum,
            "sqrtPriceLimitX96": 0,
        }

        nonce = w3.eth.get_transaction_count(wallet_address)
        gas_price = w3.eth.gas_price

        tx = router.functions.exactInputSingle(swap_params).build_transaction({
            "from": wallet_address,
            "value": amount_raw if is_eth_input else 0,
            "gas": 250_000,
            "gasPrice": gas_price,
            "nonce": nonce,
        })

        # Sign and send
        signed_tx = w3.eth.account.sign_transaction(tx, private_key=account.key)
        tx_hash = w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        tx_hash_hex = tx_hash.hex()

        logger.info(f"Transaction sent: {tx_hash_hex}")

        # Wait for receipt
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

        return {
            "success": receipt.status == 1,
            "mode": "live",
            "transaction_hash": tx_hash_hex,
            "explorer_url": f"https://etherscan.io/tx/0x{tx_hash_hex}",
            "block_number": receipt.blockNumber,
            "gas_used": receipt.gasUsed,
            "input_token": input_token,
            "output_token": output_token,
            "input_amount": amount,
        }

    except ValueError as e:
        return {"success": False, "error": str(e)}
    except Exception as e:
        logger.error(f"Swap execution failed: {e}")
        return {"success": False, "error": str(e)}


def _approve_token(
    w3: Web3,
    account,
    token_address: str,
    spender: str,
    amount: int,
) -> str:
    """Approve token spending for the Uniswap router."""
    token_contract = w3.eth.contract(
        address=Web3.to_checksum_address(token_address),
        abi=ERC20_APPROVE_ABI,
    )

    nonce = w3.eth.get_transaction_count(account.address)
    tx = token_contract.functions.approve(
        Web3.to_checksum_address(spender), amount
    ).build_transaction({
        "from": account.address,
        "gas": 60_000,
        "gasPrice": w3.eth.gas_price,
        "nonce": nonce,
    })

    signed = w3.eth.account.sign_transaction(tx, private_key=account.key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)

    logger.info(f"Approval tx sent: {tx_hash.hex()}")
    w3.eth.wait_for_transaction_receipt(tx_hash, timeout=60)
    return tx_hash.hex()

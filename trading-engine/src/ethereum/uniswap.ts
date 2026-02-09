/**
 * Uniswap V3 Integration
 * Handles token swaps on Ethereum via Uniswap V3 SwapRouter02.
 */

import { ethers } from "ethers";
import axios from "axios";
import { EthereumClient } from "./client";
import { logger } from "../utils/logger";

// Well-known Ethereum token addresses
export const ETH_TOKENS: Record<string, { address: string; decimals: number }> = {
  ETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
  WETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
  USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
  USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
  DAI: { address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", decimals: 18 },
  LINK: { address: "0x514910771AF9Ca656af840dff83E8264EcF986CA", decimals: 18 },
  UNI: { address: "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984", decimals: 18 },
};

// Uniswap V3 SwapRouter02
const SWAP_ROUTER_ADDRESS = "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45";
const SWAP_ROUTER_ABI = [
  `function exactInputSingle(tuple(
    address tokenIn,
    address tokenOut,
    uint24 fee,
    address recipient,
    uint256 amountIn,
    uint256 amountOutMinimum,
    uint160 sqrtPriceLimitX96
  ) params) external payable returns (uint256 amountOut)`,
];

const ERC20_ABI = [
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
];

export interface SwapResult {
  success: boolean;
  mode: "simulation" | "live";
  txHash?: string;
  explorerUrl?: string;
  inputToken: string;
  outputToken: string;
  inputAmount: number;
  gasUsed?: number;
  error?: string;
}

function resolveToken(symbol: string): { address: string; decimals: number } {
  if (symbol.startsWith("0x")) {
    return { address: symbol, decimals: 18 };
  }
  const token = ETH_TOKENS[symbol.toUpperCase()];
  if (!token) throw new Error(`Unknown token: ${symbol}`);
  return token;
}

/**
 * Execute a token swap via Uniswap V3.
 */
export async function executeSwap(
  client: EthereumClient,
  inputToken: string,
  outputToken: string,
  amount: number,
  slippageBps: number = 50,
  simulateOnly: boolean = true,
  feeTier: number = 3000
): Promise<SwapResult> {
  const input = resolveToken(inputToken);
  const output = resolveToken(outputToken);
  const amountRaw = ethers.parseUnits(amount.toString(), input.decimals);

  logger.info(
    `${simulateOnly ? "[SIM]" : "[LIVE]"} Uniswap swap: ${amount} ${inputToken} → ${outputToken}`
  );

  try {
    // Check gas costs
    const gasInfo = await client.getGasPrice();
    if (gasInfo.isHigh && !simulateOnly) {
      logger.warn(`Gas is high: ${gasInfo.gwei} gwei`);
    }

    if (simulateOnly) {
      return {
        success: true,
        mode: "simulation",
        inputToken,
        outputToken,
        inputAmount: amount,
      };
    }

    // ─── Live execution ───
    const wallet = client.getWallet();
    const provider = client.getProvider();
    const isEthInput = inputToken.toUpperCase() === "ETH";

    // Approve token spending if needed
    if (!isEthInput) {
      const tokenContract = new ethers.Contract(input.address, ERC20_ABI, wallet);
      const allowance = await tokenContract.allowance(
        wallet.address,
        SWAP_ROUTER_ADDRESS
      );

      if (allowance < amountRaw) {
        logger.info("Approving token spending...");
        const approveTx = await tokenContract.approve(
          SWAP_ROUTER_ADDRESS,
          ethers.MaxUint256
        );
        await approveTx.wait();
        logger.info("Approval confirmed");
      }
    }

    // Build swap
    const router = new ethers.Contract(
      SWAP_ROUTER_ADDRESS,
      SWAP_ROUTER_ABI,
      wallet
    );

    const swapParams = {
      tokenIn: input.address,
      tokenOut: output.address,
      fee: feeTier,
      recipient: wallet.address,
      amountIn: amountRaw,
      amountOutMinimum: 0, // In production, calculate from oracle price
      sqrtPriceLimitX96: 0,
    };

    const txOptions: Record<string, any> = {
      gasLimit: 250_000,
    };

    if (isEthInput) {
      txOptions.value = amountRaw;
    }

    const tx = await router.exactInputSingle(swapParams, txOptions);
    logger.info(`Transaction sent: ${tx.hash}`);

    const receipt = await tx.wait();
    const success = receipt.status === 1;

    return {
      success,
      mode: "live",
      txHash: tx.hash,
      explorerUrl: `https://etherscan.io/tx/${tx.hash}`,
      inputToken,
      outputToken,
      inputAmount: amount,
      gasUsed: receipt.gasUsed ? Number(receipt.gasUsed) : undefined,
      error: success ? undefined : "Transaction reverted",
    };
  } catch (error: any) {
    logger.error(`Uniswap swap error: ${error.message}`);
    return {
      success: false,
      mode: simulateOnly ? "simulation" : "live",
      inputToken,
      outputToken,
      inputAmount: amount,
      error: error.message,
    };
  }
}

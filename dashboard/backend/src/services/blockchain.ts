/**
 * Blockchain Service
 * Fetches on-chain data from Solana and Ethereum explorers
 * for the dashboard's trade verification and portfolio tracking.
 */

import axios from "axios";
import { logger } from "../utils/logger";

/**
 * Verify a Solana transaction via Solscan or RPC.
 */
export async function verifySolanaTransaction(
  signature: string
): Promise<{ confirmed: boolean; details?: any; error?: string }> {
  const rpcUrl =
    process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";

  try {
    const resp = await axios.post(
      rpcUrl,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }],
      },
      { timeout: 15000 }
    );

    const result = resp.data?.result;
    if (!result) {
      return { confirmed: false, error: "Transaction not found" };
    }

    return {
      confirmed: !result.meta?.err,
      details: {
        slot: result.slot,
        fee: result.meta?.fee,
        block_time: result.blockTime,
      },
    };
  } catch (error: any) {
    logger.error(`Solana verification error: ${error.message}`);
    return { confirmed: false, error: error.message };
  }
}

/**
 * Verify an Ethereum transaction via RPC.
 */
export async function verifyEthereumTransaction(
  txHash: string
): Promise<{ confirmed: boolean; details?: any; error?: string }> {
  const rpcUrl =
    process.env.ETHEREUM_RPC_URL ||
    "https://eth-sepolia.g.alchemy.com/v2/demo";

  try {
    const resp = await axios.post(
      rpcUrl,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "eth_getTransactionReceipt",
        params: [txHash],
      },
      { timeout: 15000 }
    );

    const receipt = resp.data?.result;
    if (!receipt) {
      return { confirmed: false, error: "Transaction not found" };
    }

    return {
      confirmed: receipt.status === "0x1",
      details: {
        block_number: parseInt(receipt.blockNumber, 16),
        gas_used: parseInt(receipt.gasUsed, 16),
        status: receipt.status,
      },
    };
  } catch (error: any) {
    logger.error(`Ethereum verification error: ${error.message}`);
    return { confirmed: false, error: error.message };
  }
}

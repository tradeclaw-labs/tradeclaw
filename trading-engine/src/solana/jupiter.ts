/**
 * Jupiter DEX Integration
 * Handles token swaps on Solana via the Jupiter aggregator API.
 */

import { VersionedTransaction } from "@solana/web3.js";
import axios from "axios";
import bs58 from "bs58";
import { SolanaClient } from "./client";
import { logger } from "../utils/logger";

const JUPITER_API = "https://quote-api.jup.ag/v6";

// Well-known Solana token mints
export const SOLANA_TOKENS: Record<string, string> = {
  SOL: "So11111111111111111111111111111111111111112",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
};

export interface SwapQuote {
  inputMint: string;
  outputMint: string;
  inputAmount: number;
  outputAmount: number;
  priceImpactPct: number;
  slippageBps: number;
  routePlan: any[];
  rawQuote: any;
}

export interface SwapResult {
  success: boolean;
  mode: "simulation" | "live";
  signature?: string;
  explorerUrl?: string;
  inputToken: string;
  outputToken: string;
  inputAmount: number;
  expectedOutput?: number;
  priceImpactPct?: number;
  error?: string;
}

function resolveMint(token: string): string {
  if (token.length > 20) return token;
  return SOLANA_TOKENS[token.toUpperCase()] || token;
}

function getDecimals(mint: string): number {
  if (mint === SOLANA_TOKENS.SOL) return 9;
  if (mint === SOLANA_TOKENS.USDC || mint === SOLANA_TOKENS.USDT) return 6;
  return 9; // default
}

/**
 * Get a swap quote from Jupiter.
 */
export async function getQuote(
  inputToken: string,
  outputToken: string,
  amountRaw: number,
  slippageBps: number = 50
): Promise<SwapQuote> {
  const inputMint = resolveMint(inputToken);
  const outputMint = resolveMint(outputToken);

  const { data } = await axios.get(`${JUPITER_API}/quote`, {
    params: {
      inputMint,
      outputMint,
      amount: amountRaw.toString(),
      slippageBps,
      onlyDirectRoutes: false,
    },
    timeout: 30000,
  });

  return {
    inputMint,
    outputMint,
    inputAmount: amountRaw,
    outputAmount: parseInt(data.outAmount),
    priceImpactPct: parseFloat(data.priceImpactPct || "0"),
    slippageBps,
    routePlan: data.routePlan || [],
    rawQuote: data,
  };
}

/**
 * Execute a token swap via Jupiter.
 */
export async function executeSwap(
  client: SolanaClient,
  inputToken: string,
  outputToken: string,
  amount: number,
  slippageBps: number = 50,
  simulateOnly: boolean = true
): Promise<SwapResult> {
  const inputMint = resolveMint(inputToken);
  const outputMint = resolveMint(outputToken);
  const decimals = getDecimals(inputMint);
  const amountRaw = Math.floor(amount * 10 ** decimals);

  logger.info(
    `${simulateOnly ? "[SIM]" : "[LIVE]"} Jupiter swap: ${amount} ${inputToken} → ${outputToken}`
  );

  try {
    // Get quote
    const quote = await getQuote(inputToken, outputToken, amountRaw, slippageBps);

    // Check price impact
    if (quote.priceImpactPct > 5) {
      return {
        success: false,
        mode: simulateOnly ? "simulation" : "live",
        inputToken,
        outputToken,
        inputAmount: amount,
        priceImpactPct: quote.priceImpactPct,
        error: `Price impact too high: ${quote.priceImpactPct}%`,
      };
    }

    const outputDecimals = getDecimals(outputMint);
    const expectedOutput = quote.outputAmount / 10 ** outputDecimals;

    if (simulateOnly) {
      return {
        success: true,
        mode: "simulation",
        inputToken,
        outputToken,
        inputAmount: amount,
        expectedOutput,
        priceImpactPct: quote.priceImpactPct,
      };
    }

    // ─── Live execution ───
    const keypair = client.getKeypair();
    const walletAddress = keypair.publicKey.toBase58();

    // Get swap transaction
    const { data: swapData } = await axios.post(
      `${JUPITER_API}/swap`,
      {
        quoteResponse: quote.rawQuote,
        userPublicKey: walletAddress,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: "auto",
      },
      { timeout: 30000 }
    );

    // Deserialize, sign, and send
    const swapTxBuf = Buffer.from(swapData.swapTransaction, "base64");
    const transaction = VersionedTransaction.deserialize(swapTxBuf);
    transaction.sign([keypair]);

    const connection = client.getConnection();
    const signature = await connection.sendTransaction(transaction, {
      skipPreflight: false,
      maxRetries: 3,
    });

    logger.info(`Transaction sent: ${signature}`);

    // Confirm
    const confirmation = await connection.confirmTransaction(signature, "confirmed");
    const success = !confirmation.value.err;

    return {
      success,
      mode: "live",
      signature,
      explorerUrl: `https://solscan.io/tx/${signature}`,
      inputToken,
      outputToken,
      inputAmount: amount,
      expectedOutput,
      priceImpactPct: quote.priceImpactPct,
      error: success ? undefined : "Transaction failed on-chain",
    };
  } catch (error: any) {
    logger.error(`Jupiter swap error: ${error.message}`);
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

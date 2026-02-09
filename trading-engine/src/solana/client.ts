/**
 * Solana Client
 * Handles connection, wallet management, and basic Solana operations.
 */

import {
  Connection,
  Keypair,
  PublicKey,
  LAMPORTS_PER_SOL,
  clusterApiUrl,
} from "@solana/web3.js";
import bs58 from "bs58";
import { TradingConfig } from "../utils/config";
import { logger } from "../utils/logger";

export class SolanaClient {
  private connection: Connection;
  private keypair: Keypair | null = null;
  private config: TradingConfig;

  constructor(config: TradingConfig) {
    this.config = config;
    const rpcUrl =
      config.tradeMode === "live"
        ? config.solanaMainnetRpcUrl
        : config.solanaRpcUrl;

    this.connection = new Connection(rpcUrl, "confirmed");
    this.loadWallet();
  }

  private loadWallet(): void {
    if (!this.config.solanaPrivateKey) {
      logger.warn("No Solana private key configured — read-only mode");
      return;
    }

    try {
      // Try base58 format
      const decoded = bs58.decode(this.config.solanaPrivateKey);
      this.keypair = Keypair.fromSecretKey(decoded);
      logger.info(`Solana wallet loaded: ${this.keypair.publicKey.toBase58()}`);
    } catch {
      try {
        // Try JSON byte array
        const keyArray = JSON.parse(this.config.solanaPrivateKey);
        this.keypair = Keypair.fromSecretKey(Uint8Array.from(keyArray));
        logger.info(
          `Solana wallet loaded: ${this.keypair.publicKey.toBase58()}`
        );
      } catch (e) {
        logger.error("Failed to load Solana wallet — invalid key format");
      }
    }
  }

  getConnection(): Connection {
    return this.connection;
  }

  getKeypair(): Keypair {
    if (!this.keypair) {
      throw new Error("Solana wallet not configured");
    }
    return this.keypair;
  }

  getWalletAddress(): string {
    if (!this.keypair) {
      throw new Error("Solana wallet not configured");
    }
    return this.keypair.publicKey.toBase58();
  }

  async getBalance(): Promise<{
    sol: number;
    lamports: number;
  }> {
    const pubkey = this.keypair
      ? this.keypair.publicKey
      : new PublicKey("11111111111111111111111111111111");

    const lamports = await this.connection.getBalance(pubkey);
    return {
      sol: lamports / LAMPORTS_PER_SOL,
      lamports,
    };
  }

  async getTokenBalance(mintAddress: string): Promise<number> {
    if (!this.keypair) return 0;

    try {
      const mint = new PublicKey(mintAddress);
      const tokenAccounts =
        await this.connection.getParsedTokenAccountsByOwner(
          this.keypair.publicKey,
          { mint }
        );

      if (tokenAccounts.value.length === 0) return 0;

      const balance =
        tokenAccounts.value[0].account.data.parsed.info.tokenAmount.uiAmount;
      return balance || 0;
    } catch (error) {
      logger.error(`Error getting token balance for ${mintAddress}:`, error);
      return 0;
    }
  }

  async getRecentBlockhash(): Promise<string> {
    const { blockhash } = await this.connection.getLatestBlockhash();
    return blockhash;
  }

  isLive(): boolean {
    return this.config.tradeMode === "live";
  }
}

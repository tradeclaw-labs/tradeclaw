/**
 * Ethereum Client
 * Handles connection, wallet management, and basic Ethereum operations.
 */

import { ethers } from "ethers";
import { TradingConfig } from "../utils/config";
import { logger } from "../utils/logger";

export class EthereumClient {
  private provider: ethers.JsonRpcProvider;
  private wallet: ethers.Wallet | null = null;
  private config: TradingConfig;

  constructor(config: TradingConfig) {
    this.config = config;
    const rpcUrl =
      config.tradeMode === "live"
        ? config.ethereumMainnetRpcUrl
        : config.ethereumRpcUrl;

    this.provider = new ethers.JsonRpcProvider(rpcUrl);
    this.loadWallet();
  }

  private loadWallet(): void {
    if (!this.config.ethereumPrivateKey) {
      logger.warn("No Ethereum private key configured — read-only mode");
      return;
    }

    try {
      let key = this.config.ethereumPrivateKey;
      if (!key.startsWith("0x")) key = "0x" + key;
      this.wallet = new ethers.Wallet(key, this.provider);
      logger.info(`Ethereum wallet loaded: ${this.wallet.address}`);
    } catch (e) {
      logger.error("Failed to load Ethereum wallet — invalid key format");
    }
  }

  getProvider(): ethers.JsonRpcProvider {
    return this.provider;
  }

  getWallet(): ethers.Wallet {
    if (!this.wallet) {
      throw new Error("Ethereum wallet not configured");
    }
    return this.wallet;
  }

  getWalletAddress(): string {
    if (!this.wallet) {
      throw new Error("Ethereum wallet not configured");
    }
    return this.wallet.address;
  }

  async getBalance(): Promise<{
    eth: number;
    wei: bigint;
  }> {
    const address = this.wallet
      ? this.wallet.address
      : "0x0000000000000000000000000000000000000000";
    const wei = await this.provider.getBalance(address);
    return {
      eth: parseFloat(ethers.formatEther(wei)),
      wei,
    };
  }

  async getTokenBalance(
    tokenAddress: string,
    decimals: number = 18
  ): Promise<number> {
    if (!this.wallet) return 0;

    const erc20Abi = [
      "function balanceOf(address owner) view returns (uint256)",
    ];
    const contract = new ethers.Contract(tokenAddress, erc20Abi, this.provider);

    try {
      const balance = await contract.balanceOf(this.wallet.address);
      return parseFloat(ethers.formatUnits(balance, decimals));
    } catch (error) {
      logger.error(`Error getting token balance for ${tokenAddress}:`, error);
      return 0;
    }
  }

  async getGasPrice(): Promise<{
    gwei: number;
    estimatedSwapCostEth: number;
    isHigh: boolean;
  }> {
    const feeData = await this.provider.getFeeData();
    const gasPrice = feeData.gasPrice || BigInt(0);
    const gwei = parseFloat(ethers.formatUnits(gasPrice, "gwei"));
    const swapCostWei = gasPrice * BigInt(150_000);
    const swapCostEth = parseFloat(ethers.formatEther(swapCostWei));

    return {
      gwei,
      estimatedSwapCostEth: swapCostEth,
      isHigh: gwei > 50,
    };
  }

  isLive(): boolean {
    return this.config.tradeMode === "live";
  }
}

/**
 * Ethereum Wallet Utilities
 * Mnemonic-based wallet generation and derivation.
 */

import { ethers } from "ethers";
import * as bip39 from "bip39";

/**
 * Generate a new Ethereum wallet with mnemonic.
 * ⚠️ Store the mnemonic securely! Never log it.
 */
export function generateWallet(): {
  address: string;
  mnemonic: string;
} {
  const wallet = ethers.Wallet.createRandom();
  return {
    address: wallet.address,
    mnemonic: wallet.mnemonic?.phrase || "",
  };
}

/**
 * Restore a wallet from mnemonic.
 */
export function fromMnemonic(
  mnemonic: string,
  path: string = "m/44'/60'/0'/0/0"
): {
  address: string;
  wallet: ethers.HDNodeWallet;
} {
  const wallet = ethers.HDNodeWallet.fromMnemonic(
    ethers.Mnemonic.fromPhrase(mnemonic),
    path
  );
  return {
    address: wallet.address,
    wallet,
  };
}

/**
 * Validate an Ethereum address.
 */
export function isValidAddress(address: string): boolean {
  return ethers.isAddress(address);
}

/**
 * Get checksum address.
 */
export function toChecksumAddress(address: string): string {
  return ethers.getAddress(address);
}

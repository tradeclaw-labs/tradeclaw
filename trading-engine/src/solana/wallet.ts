/**
 * Solana Wallet Utilities
 * Mnemonic-based wallet generation and derivation.
 */

import { Keypair } from "@solana/web3.js";
import * as bip39 from "bip39";
import bs58 from "bs58";

/**
 * Generate a new Solana wallet with mnemonic.
 * ⚠️ Store the mnemonic securely! Never log it.
 */
export function generateWallet(): {
  publicKey: string;
  mnemonic: string;
} {
  const mnemonic = bip39.generateMnemonic(256);
  const seed = bip39.mnemonicToSeedSync(mnemonic).slice(0, 32);
  const keypair = Keypair.fromSeed(seed);

  return {
    publicKey: keypair.publicKey.toBase58(),
    mnemonic, // ⚠️ SENSITIVE — store securely
  };
}

/**
 * Restore a wallet from mnemonic.
 */
export function fromMnemonic(mnemonic: string): {
  publicKey: string;
  keypair: Keypair;
} {
  if (!bip39.validateMnemonic(mnemonic)) {
    throw new Error("Invalid mnemonic phrase");
  }
  const seed = bip39.mnemonicToSeedSync(mnemonic).slice(0, 32);
  const keypair = Keypair.fromSeed(seed);

  return {
    publicKey: keypair.publicKey.toBase58(),
    keypair,
  };
}

/**
 * Get public key from a base58-encoded private key.
 */
export function publicKeyFromPrivate(privateKeyBase58: string): string {
  const decoded = bs58.decode(privateKeyBase58);
  const keypair = Keypair.fromSecretKey(decoded);
  return keypair.publicKey.toBase58();
}

/**
 * Validate a Solana address.
 */
export function isValidAddress(address: string): boolean {
  try {
    const bytes = bs58.decode(address);
    return bytes.length === 32;
  } catch {
    return false;
  }
}

/**
 * Solana Integration Tests
 */

import { SOLANA_TOKENS } from "../src/solana/jupiter";
import { isValidAddress } from "../src/solana/wallet";

describe("Solana Tokens", () => {
  test("should have SOL mint address", () => {
    expect(SOLANA_TOKENS.SOL).toBe(
      "So11111111111111111111111111111111111111112"
    );
  });

  test("should have USDC mint address", () => {
    expect(SOLANA_TOKENS.USDC).toBe(
      "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
    );
  });

  test("should have all expected tokens", () => {
    expect(Object.keys(SOLANA_TOKENS)).toContain("SOL");
    expect(Object.keys(SOLANA_TOKENS)).toContain("USDC");
    expect(Object.keys(SOLANA_TOKENS)).toContain("USDT");
    expect(Object.keys(SOLANA_TOKENS)).toContain("JUP");
    expect(Object.keys(SOLANA_TOKENS)).toContain("BONK");
  });
});

describe("Solana Wallet Validation", () => {
  test("should validate correct Solana address", () => {
    // Valid base58 32-byte address
    expect(
      isValidAddress("11111111111111111111111111111111")
    ).toBe(true);
  });

  test("should reject invalid addresses", () => {
    expect(isValidAddress("")).toBe(false);
    expect(isValidAddress("0x1234")).toBe(false);
    expect(isValidAddress("not_an_address")).toBe(false);
  });
});

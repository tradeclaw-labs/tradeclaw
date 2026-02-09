/**
 * Ethereum Integration Tests
 */

import { ETH_TOKENS } from "../src/ethereum/uniswap";
import { isValidAddress, toChecksumAddress } from "../src/ethereum/wallet";

describe("Ethereum Tokens", () => {
  test("should have WETH address", () => {
    expect(ETH_TOKENS.WETH.address).toBe(
      "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2"
    );
  });

  test("should have USDC with 6 decimals", () => {
    expect(ETH_TOKENS.USDC.decimals).toBe(6);
  });

  test("should have all expected tokens", () => {
    expect(Object.keys(ETH_TOKENS)).toContain("ETH");
    expect(Object.keys(ETH_TOKENS)).toContain("USDC");
    expect(Object.keys(ETH_TOKENS)).toContain("DAI");
    expect(Object.keys(ETH_TOKENS)).toContain("LINK");
    expect(Object.keys(ETH_TOKENS)).toContain("UNI");
  });
});

describe("Ethereum Wallet Validation", () => {
  test("should validate correct Ethereum address", () => {
    expect(
      isValidAddress("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48")
    ).toBe(true);
  });

  test("should reject invalid addresses", () => {
    expect(isValidAddress("")).toBe(false);
    expect(isValidAddress("not_an_address")).toBe(false);
    expect(isValidAddress("0x123")).toBe(false);
  });

  test("should compute checksum address", () => {
    const checksummed = toChecksumAddress(
      "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48"
    );
    expect(checksummed).toBe("0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48");
  });
});

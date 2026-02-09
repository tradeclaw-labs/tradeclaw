/**
 * Custom hook for wallet connection state management.
 */

import { useState, useCallback, useEffect } from "react";

interface WalletState {
  connected: boolean;
  address: string;
  chain: "solana" | "ethereum" | "";
  balance: number;
}

export function useWallet() {
  const [wallet, setWallet] = useState<WalletState>({
    connected: false,
    address: "",
    chain: "",
    balance: 0,
  });

  // Check for existing connection on mount
  useEffect(() => {
    const saved = typeof window !== "undefined"
      ? localStorage.getItem("wallet_connection")
      : null;
    if (saved) {
      try {
        setWallet(JSON.parse(saved));
      } catch {
        // ignore
      }
    }
  }, []);

  const connectPhantom = useCallback(async () => {
    try {
      const { solana } = window as any;
      if (!solana?.isPhantom) {
        throw new Error("Phantom wallet not found");
      }
      const response = await solana.connect();
      const addr = response.publicKey.toString();
      const state: WalletState = {
        connected: true,
        address: addr,
        chain: "solana",
        balance: 0,
      };
      setWallet(state);
      localStorage.setItem("wallet_connection", JSON.stringify(state));
      return addr;
    } catch (error) {
      console.error("Phantom connection error:", error);
      throw error;
    }
  }, []);

  const connectMetaMask = useCallback(async () => {
    try {
      const { ethereum } = window as any;
      if (!ethereum?.isMetaMask) {
        throw new Error("MetaMask not found");
      }
      const accounts = await ethereum.request({
        method: "eth_requestAccounts",
      });
      const addr = accounts[0];
      const state: WalletState = {
        connected: true,
        address: addr,
        chain: "ethereum",
        balance: 0,
      };
      setWallet(state);
      localStorage.setItem("wallet_connection", JSON.stringify(state));
      return addr;
    } catch (error) {
      console.error("MetaMask connection error:", error);
      throw error;
    }
  }, []);

  const disconnect = useCallback(() => {
    setWallet({ connected: false, address: "", chain: "", balance: 0 });
    localStorage.removeItem("wallet_connection");
  }, []);

  return {
    ...wallet,
    connectPhantom,
    connectMetaMask,
    disconnect,
  };
}

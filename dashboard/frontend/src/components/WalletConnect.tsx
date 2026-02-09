"use client";

import { useState } from "react";

interface WalletConnectProps {
  onConnect?: (address: string, chain: string) => void;
}

export default function WalletConnect({ onConnect }: WalletConnectProps) {
  const [connected, setConnected] = useState(false);
  const [address, setAddress] = useState("");
  const [chain, setChain] = useState("");

  const connectPhantom = async () => {
    try {
      const { solana } = window as any;
      if (!solana?.isPhantom) {
        window.open("https://phantom.app/", "_blank");
        return;
      }
      const response = await solana.connect();
      const addr = response.publicKey.toString();
      setAddress(addr);
      setChain("solana");
      setConnected(true);
      onConnect?.(addr, "solana");
    } catch (error) {
      console.error("Phantom connect error:", error);
    }
  };

  const connectMetaMask = async () => {
    try {
      const { ethereum } = window as any;
      if (!ethereum?.isMetaMask) {
        window.open("https://metamask.io/", "_blank");
        return;
      }
      const accounts = await ethereum.request({
        method: "eth_requestAccounts",
      });
      const addr = accounts[0];
      setAddress(addr);
      setChain("ethereum");
      setConnected(true);
      onConnect?.(addr, "ethereum");
    } catch (error) {
      console.error("MetaMask connect error:", error);
    }
  };

  const disconnect = () => {
    setConnected(false);
    setAddress("");
    setChain("");
  };

  if (connected) {
    return (
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-dark-400">Connected ({chain})</p>
            <p className="text-sm text-white font-mono mt-1">
              {address.slice(0, 6)}...{address.slice(-4)}
            </p>
          </div>
          <button
            onClick={disconnect}
            className="text-sm text-dark-500 hover:text-red-400 transition"
          >
            Disconnect
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-dark-800 border border-dark-700 rounded-xl p-4">
      <p className="text-sm text-dark-400 mb-3">Connect a wallet</p>
      <div className="flex space-x-3">
        <button
          onClick={connectPhantom}
          className="flex-1 bg-purple-900/30 border border-purple-800/50 hover:border-purple-600 text-purple-300 px-4 py-2.5 rounded-lg text-sm transition"
        >
          👻 Phantom
        </button>
        <button
          onClick={connectMetaMask}
          className="flex-1 bg-orange-900/30 border border-orange-800/50 hover:border-orange-600 text-orange-300 px-4 py-2.5 rounded-lg text-sm transition"
        >
          🦊 MetaMask
        </button>
      </div>
    </div>
  );
}

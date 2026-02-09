"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout, getUser } from "@/lib/auth";

const navItems = [
  { href: "/dashboard", label: "Overview", icon: "📊" },
  { href: "/dashboard/trades", label: "Trades", icon: "💱" },
  { href: "/dashboard/agents", label: "Agents", icon: "🤖" },
  { href: "/dashboard/leaderboard", label: "Leaderboard", icon: "🏆" },
];

export default function Navbar() {
  const pathname = usePathname();
  const user = getUser();

  return (
    <nav className="bg-dark-900 border-b border-dark-800 px-6 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center space-x-8">
          <Link href="/dashboard" className="flex items-center space-x-2">
            <span className="text-xl">🦀</span>
            <span className="text-lg font-bold text-white">TradeClaw</span>
          </Link>

          <div className="flex items-center space-x-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-2 rounded-lg text-sm transition ${
                  pathname === item.href
                    ? "bg-dark-800 text-claw-400"
                    : "text-dark-400 hover:text-white hover:bg-dark-800"
                }`}
              >
                <span className="mr-1">{item.icon}</span>
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <span className="text-sm text-dark-400">{user?.email}</span>
          <button
            onClick={logout}
            className="text-sm text-dark-400 hover:text-red-400 transition"
          >
            Logout
          </button>
        </div>
      </div>
    </nav>
  );
}

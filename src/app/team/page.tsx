"use client";

import Link from "next/link";
import { Press_Start_2P } from "next/font/google";

const pixel = Press_Start_2P({ subsets: ["latin"], weight: "400" });

const people = [
  {
    id: "codex",
    name: "Codex",
    role: "Engineer",
    blurb: "Ships pixels, exports, and keeps the studio snappy.",
    align: "left",
  },
  {
    id: "parikshit",
    name: "Parikshit",
    role: "Founder / Creative",
    blurb: "Vision, product direction, and the sticky-note soul.",
    align: "center",
  },
  {
    id: "claude",
    name: "Claude",
    role: "AI Collaborator",
    blurb: "Helps craft flows, copy, and keeps things sharp.",
    align: "right",
  },
];

export default function TeamPage() {
  return (
    <div className={`min-h-screen relative overflow-hidden text-white ${pixel.className}`}>
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.05) 0, transparent 24%), radial-gradient(circle at 80% 35%, rgba(255,255,255,0.05) 0, transparent 22%), radial-gradient(circle at 52% 48%, rgba(90,132,255,0.22) 0, transparent 46%), radial-gradient(circle at 80% 80%, rgba(180,90,255,0.18) 0, transparent 40%), radial-gradient(circle at 18% 78%, rgba(255,120,120,0.16) 0, transparent 32%), #05060a",
        }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.08),transparent_35%),radial-gradient(circle_at_80%_70%,rgba(255,255,255,0.05),transparent_38%)]" />

      <div className="relative z-10 max-w-6xl mx-auto px-6 py-14">
        <div className="flex items-center justify-between mb-10">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[0.12em]">TEAM</h1>
          <Link
            href="/"
            className="px-3 py-2 text-[10px] uppercase tracking-[0.16em] border border-white/20 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
          >
            Home
          </Link>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          {people.map((p) => (
            <div
              key={p.id}
              className={`rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm shadow-[0_12px_30px_rgba(0,0,0,0.35)] ${
                p.align === "center" ? "sm:order-2" : p.align === "right" ? "sm:order-3" : "sm:order-1"
              }`}
            >
              <div className="text-sm uppercase tracking-[0.14em] text-white">{p.name}</div>
              <div className="text-[11px] text-white/70 mt-1">{p.role}</div>
              <p className="text-[11px] text-white/80 mt-2 leading-relaxed">{p.blurb}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

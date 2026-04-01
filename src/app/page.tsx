"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Press_Start_2P } from "next/font/google";

const pixel = Press_Start_2P({ subsets: ["latin"], weight: "400" });
const playlistUrl = "https://open.spotify.com/playlist/37i9dQZF1DXdPec7aLTmlC?si=placeholder";

type Stage = "loading" | "type" | "hero";

export default function Home() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("loading");
  const [progress, setProgress] = useState(0);
  const [typed, setTyped] = useState("");
  const [heroVisible, setHeroVisible] = useState(false);
  const [bgVisible, setBgVisible] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [leaving, setLeaving] = useState(false);
  const target = useMemo(() => "STICKYANIMATION.IO", []);

  useEffect(() => {
    // loading bar anim
    const steps = [0, 18, 42, 63, 81, 94, 100];
    steps.forEach((v, i) => {
      setTimeout(() => setProgress(v), 220 + i * 160);
    });
    const toType = setTimeout(() => setStage("type"), 1500);
    return () => clearTimeout(toType);
  }, []);

  useEffect(() => {
    if (stage !== "type") return;
    let idx = 0;
    const id = setInterval(() => {
      idx += 1;
      setTyped(target.slice(0, idx));
      if (idx >= target.length) {
        clearInterval(id);
        setTimeout(() => setStage("hero"), 550);
      }
    }, 45);
    return () => clearInterval(id);
  }, [stage, target]);

  useEffect(() => {
    if (stage === "hero") {
      const t = setTimeout(() => setHeroVisible(true), 40);
      return () => clearTimeout(t);
    }
  }, [stage]);

  useEffect(() => {
    if (stage === "hero") {
      const t = setTimeout(() => setBgVisible(true), 20);
      return () => clearTimeout(t);
    }
  }, [stage]);

  // Smooth trailing pencil cursor.
  useEffect(() => {
    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const pos = { x: target.x, y: target.y };
    let raf = 0;

    const handleMove = (e: MouseEvent) => {
      target.x = e.clientX;
      target.y = e.clientY;
    };

    const tick = () => {
      const lerp = 0.12;
      pos.x += (target.x - pos.x) * lerp;
      pos.y += (target.y - pos.y) * lerp;
      setCursorPos({ x: pos.x, y: pos.y });
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", handleMove);
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  if (stage === "loading") {
    return (
      <div className={`min-h-screen bg-black text-white flex items-center justify-center ${pixel.className}`}>
        <div className="flex flex-col items-center gap-4 text-center px-4">
          <div className="text-sm sm:text-base tracking-[0.2em]">LOADING...</div>
          <div className="w-72 h-2 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white transition-[width] duration-200 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="text-[10px] text-white/70">{progress}%</div>
          <div className="text-[10px] text-[#ff5c4d]">KEEP AUDIO ON FOR THE FULL EXPERIENCE!</div>
        </div>
      </div>
    );
  }

  if (stage === "type") {
    return (
      <div className={`min-h-screen bg-black text-white flex items-center justify-center ${pixel.className}`}>
        <div className="text-4xl sm:text-5xl md:text-6xl tracking-[0.15em] drop-shadow-[0_8px_0_rgba(0,0,0,0.45)]">
          {typed}
          <span className="animate-pulse">_</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen relative overflow-hidden text-white ${pixel.className}`}>
      <div
        className={`pointer-events-none fixed inset-0 z-50 bg-black transition-opacity duration-700 ${
          leaving ? "opacity-90" : "opacity-0"
        }`}
        aria-hidden
      />

      <div
        className={`absolute inset-0 transition-opacity duration-700 ${bgVisible ? "opacity-100" : "opacity-0"}`}
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.04) 0, transparent 24%), radial-gradient(circle at 80% 35%, rgba(255,255,255,0.04) 0, transparent 22%), radial-gradient(circle at 52% 48%, rgba(90,132,255,0.22) 0, transparent 46%), radial-gradient(circle at 80% 80%, rgba(180,90,255,0.18) 0, transparent 40%), radial-gradient(circle at 18% 78%, rgba(255,120,120,0.16) 0, transparent 32%), #05060a",
        }}
      />
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${bgVisible ? "opacity-100" : "opacity-0"} bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.08),transparent_35%),radial-gradient(circle_at_80%_70%,rgba(255,255,255,0.05),transparent_38%)]`}
      />
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${bgVisible ? "opacity-60" : "opacity-0"} mix-blend-screen`}
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0, rgba(255,255,255,0.04) 3px, transparent 3px, transparent 28px), repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0, rgba(255,255,255,0.04) 3px, transparent 3px, transparent 28px)",
        }}
      />

      <header className="relative z-10 flex items-center justify-center pt-6">
        <nav className="flex gap-4 bg-[#0a0b12]/80 border border-white/10 rounded-xl px-5 py-2 shadow-[0_8px_30px_rgba(0,0,0,0.4)]">
          {[
            ["home", "/"],
            ["studio", "/studio"],
            ["team", "/team"],
          ].map(([label, href]) => (
            <Link
              key={label}
              href={href}
              className="px-3 py-2 text-[10px] tracking-widest uppercase border border-white/10 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>

      <main
        className={`relative z-10 flex flex-col items-center justify-center text-center px-6 py-16 h-[calc(100vh-60px)] transition-opacity duration-700 ${
          heroVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl drop-shadow-[0_10px_0_rgba(0,0,0,0.45)]">
          STICKYANIMATION.IO
        </div>
        <p className="mt-5 text-xs sm:text-sm text-white/80 max-w-xl leading-relaxed">
          A playful frame-by-frame sticky-note animation studio. Draw, preview, and export in seconds.
        </p>
        <div className="mt-8 flex gap-4">
          <button
            onClick={() => {
              if (leaving) return;
              setLeaving(true);
              setTimeout(() => router.push("/studio"), 520);
            }}
            className="px-4 py-2.5 text-[11px] uppercase tracking-[0.18em] bg-white text-black rounded-lg shadow-lg hover:translate-y-[-1px] transition-all"
          >
            Enter studio
          </button>
          <Link
            href="/studio/new"
            className="px-4 py-2.5 text-[11px] uppercase tracking-[0.18em] border border-white/50 text-white rounded-lg hover:bg-white/10 transition-colors"
          >
            New project
          </Link>
        </div>
      </main>

      <section
        id="team"
        className={`relative z-10 px-6 pb-16 transition-opacity duration-700 ${heroVisible ? "opacity-100" : "opacity-0"}`}
      >
        <div className="max-w-5xl mx-auto mt-4 grid gap-4 sm:grid-cols-3">
          {[
            {
              id: "parikshit",
              name: "Parikshit",
              role: "Founder / Creative",
              blurb: "Vision, product direction, and the sticky-note soul.",
            },
            {
              id: "claude",
              name: "Claude",
              role: "AI Collaborator",
              blurb: "Helps craft flows, copy, and keeps things sharp.",
            },
            {
              id: "codex",
              name: "Codex",
              role: "Engineer",
              blurb: "Ships the pixels, exports, and timeline magic.",
            },
          ].map((member) => (
            <div
              key={member.id}
              id={member.id}
              className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm shadow-[0_12px_30px_rgba(0,0,0,0.35)]"
            >
              <div className="text-sm uppercase tracking-[0.14em] text-white">{member.name}</div>
              <div className="text-[11px] text-white/70 mt-1">{member.role}</div>
              <p className="text-[11px] text-white/80 mt-2 leading-relaxed">{member.blurb}</p>
            </div>
          ))}
        </div>
      </section>

      <div
        className="pointer-events-none fixed z-50 text-2xl sm:text-3xl select-none transition-transform duration-75"
        style={{ left: `${cursorPos.x}px`, top: `${cursorPos.y}px`, transform: "translate(-30%, -40%)" }}
        aria-hidden
      >
        ✏️
      </div>

      <div className="fixed bottom-4 left-4 z-40">
        <a
          href={playlistUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/70 text-white text-xs border border-white/10 shadow-lg hover:bg-black/80 transition-colors"
        >
          ▶ Play music (Spotify)
        </a>
      </div>
    </div>
  );
}

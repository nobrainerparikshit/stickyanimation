"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listProjects, deleteProject, type ProjectMeta } from "@/storage/projectRepo";

function formatRelative(iso: string) {
  const d = new Date(iso);
  const ms = Date.now() - d.getTime();
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export default function StudioPage() {
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    listProjects()
      .then((p) => {
        if (mounted) setProjects(p);
      })
      .catch(() => {
        if (mounted) setProjects([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const hasProjects = useMemo(() => (projects?.length ?? 0) > 0, [projects]);

  return (
    <div className="min-h-screen bg-[radial-gradient(1200px_700px_at_10%_-10%,rgba(94,186,255,0.16),transparent),radial-gradient(900px_700px_at_90%_-5%,rgba(255,163,128,0.12),transparent),linear-gradient(180deg,#f6f2e8,#f2efe6)] px-6 py-12">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Studio</p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">
              thestickyanimation.io
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Draw frame-by-frame on a single sticky, preview, and export instantly.
            </p>
          </div>

          <div className="flex gap-3 items-center">
            <Link
              href="/studio/new"
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-slate-900 text-white shadow-md shadow-slate-900/10 hover:shadow-lg hover:-translate-y-[1px] transition-all text-sm font-medium"
            >
              New project
            </Link>
          </div>
        </div>

        {projects === null ? (
          <div className="text-slate-500">Loading…</div>
        ) : hasProjects ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.projectId}
                className="group rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm hover:shadow-md transition-all p-4"
              >
                <Link href={`/studio/${p.projectId}`} className="block">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[15px] leading-5 text-slate-900">
                        {p.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Updated {formatRelative(p.updatedAt)}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {p.projectId.slice(0, 6)}
                    </div>
                  </div>
                  <div className="mt-4 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center px-3 text-xs text-slate-600 group-hover:border-slate-300">
                    Open studio
                  </div>
                </Link>
                <div className="mt-3 flex justify-end">
                  <button
                    className="text-xs text-red-500 hover:text-red-600"
                    disabled={busyId === p.projectId}
                    onClick={async (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!confirm("Delete this project?")) return;
                      setBusyId(p.projectId);
                      try {
                        await deleteProject(p.projectId);
                        setProjects((cur) => cur?.filter((it) => it.projectId !== p.projectId) ?? []);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >
                    {busyId === p.projectId ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white/90 p-6 shadow-sm">
            <div className="font-semibold text-slate-900">No projects yet.</div>
            <div className="text-slate-600 text-sm mt-2">
              Create your first sticky-note animation project.
            </div>
            <div className="mt-5">
              <Link
                href="/studio/new"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-slate-900 text-white shadow-md shadow-slate-900/10 hover:shadow-lg hover:-translate-y-[1px] transition-all text-sm font-medium"
              >
                New project
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

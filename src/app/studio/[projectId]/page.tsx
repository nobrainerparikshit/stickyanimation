"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getProject } from "@/storage/projectRepo";
import type { StickyAnimationProject } from "@/domain/project/projectTypes";
import { StudioEditor } from "@/components/studio/StudioEditor";

export default function ProjectEditorPage({
  params,
}: {
  // Next.js may type route params as a Promise in some configurations.
  params: Promise<{ projectId: string }>;
}) {
  const router = useRouter();
  const [project, setProject] = useState<StickyAnimationProject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const resolved = await Promise.resolve(params);
        if (!mounted) return;
        setProjectId(resolved.projectId);

        const p = await getProject(resolved.projectId);
        if (!mounted) return;
        if (!p) {
          setError("Project not found in this browser.");
          setProject(null);
          return;
        }
        setProject(p);
      } catch (e) {
        if (!mounted) return;
        setError(e instanceof Error ? e.message : "Failed to load project");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [params]);

  const frameCount = useMemo(
    () => (project?.frames?.length ?? 0).toString(),
    [project]
  );

  if (error) {
    return (
      <div className="min-h-screen bg-[radial-gradient(1200px_700px_at_20%_0%,rgba(120,120,255,0.18),transparent),var(--background)] px-6 py-10">
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.03)] p-6">
            <div className="font-medium">Couldn&apos;t open project</div>
            <div className="text-sm opacity-80 mt-2">{error}</div>
            <button
              className="mt-5 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[linear-gradient(180deg,rgba(255,255,255,0.14),rgba(255,255,255,0.06))] border border-[rgba(255,255,255,0.14)] hover:border-[rgba(255,255,255,0.24)] transition-colors text-sm font-medium"
              onClick={() => router.replace("/studio")}
            >
              Back to studio
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-[radial-gradient(1200px_700px_at_20%_0%,rgba(120,120,255,0.18),transparent),var(--background)] px-6 py-10">
        <div className="max-w-3xl mx-auto">
          <div className="rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.03)] p-6">
            <div className="font-medium">Loading project…</div>
            <div className="text-sm opacity-80 mt-2">
              {frameCount} frames
            </div>
          </div>
        </div>
      </div>
    );
  }

  return projectId ? <StudioEditor initialProject={project} /> : null;
}


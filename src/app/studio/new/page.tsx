"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createNewProject } from "@/storage/projectRepo";
import { makeDefaultProject } from "@/domain/project/defaultProject";

export default function NewProjectPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const project = makeDefaultProject({ name: "thestickyanimation.io" });
        await createNewProject(project);
        if (!mounted) return;
        router.replace(`/studio/${project.projectId}`);
      } catch (e) {
        if (!mounted) return;
        setError(e instanceof Error ? e.message : "Failed to create project");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[radial-gradient(1200px_700px_at_20%_0%,rgba(120,120,255,0.18),transparent),var(--background)] px-6 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.03)] p-6">
          <div className="font-medium text-lg">Creating a project…</div>
          {error ? <div className="text-sm opacity-80 mt-2">{error}</div> : null}
        </div>
      </div>
    </div>
  );
}


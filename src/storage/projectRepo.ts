import { getDb } from "./idb";
import { validateProject } from "@/domain/project/projectSchema";
import type { StickyAnimationProject } from "@/domain/project/projectTypes";

export type ProjectMeta = {
  projectId: string;
  name: string;
  updatedAt: string;
};

export async function listProjects(): Promise<ProjectMeta[]> {
  const db = await getDb();
  const all = await db.getAll("projects");
  return all
    .map((r) => ({
      projectId: r.projectId,
      name: r.project.meta.name,
      updatedAt: r.project.meta.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(
  projectId: string
): Promise<StickyAnimationProject | null> {
  const db = await getDb();
  const record = await db.get("projects", projectId);
  if (!record) return null;

  const parsed = validateProject(record.project);
  if (!parsed.success) return null;
  return parsed.data;
}

export async function saveProject(project: StickyAnimationProject) {
  const parsed = validateProject(project);
  if (!parsed.success) {
    throw new Error(
      `Invalid project model: ${parsed.error.issues.map((i) => i.message).join("; ")}`
    );
  }

  const db = await getDb();
  await db.put("projects", { projectId: project.projectId, project });
}

export async function deleteProject(projectId: string) {
  const db = await getDb();
  await db.delete("projects", projectId);
}

export async function createNewProject(project: StickyAnimationProject) {
  // Same as save for now (idempotent).
  await saveProject(project);
}


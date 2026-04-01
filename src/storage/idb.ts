import { openDB, type IDBPDatabase } from "idb";
import type { StickyAnimationProject } from "@/domain/project/projectTypes";

const DB_NAME = "thestickyanimation-db";
const DB_VERSION = 1;

export type ProjectRecord = {
  projectId: string;
  project: StickyAnimationProject;
};

let dbPromise: Promise<IDBPDatabase<{ projects: ProjectRecord }>> | null = null;

export function getDb() {
  if (dbPromise) return dbPromise;

  dbPromise = openDB<{ projects: ProjectRecord }>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("projects")) {
        db.createObjectStore("projects", { keyPath: "projectId" });
      }
    },
  });

  return dbPromise;
}


import { useMemo } from "react";
import { create } from "zustand";

import { idbGet, idbSet } from "./idb";
import { uid } from "./format";
import type { ChatMessage, Doc, Folder, Settings } from "./types";

const STORAGE_KEY = "library-v1";

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  defaultFilter: "document",
  ocrLang: "eng",
  autoOcr: false,
  jpegQuality: 0.82,
  gridView: true,
};

type Persisted = {
  docs: Doc[];
  folders: Folder[];
  settings: Settings;
  chats: Record<string, ChatMessage[]>;
  seeded: boolean;
};

type LibraryState = Persisted & {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addDoc: (doc: Doc) => void;
  addDocs: (docs: Doc[]) => void;
  updateDoc: (id: string, patch: Partial<Doc>) => void;
  removeDoc: (id: string) => void;
  trashDoc: (id: string, trashed: boolean) => void;
  toggleFavorite: (id: string) => void;
  emptyTrash: () => void;
  addFolder: (name: string) => Folder;
  removeFolder: (id: string) => void;
  setSettings: (patch: Partial<Settings>) => void;
  appendChat: (docId: string, message: ChatMessage) => void;
  clearChat: (docId: string) => void;
};

function snapshot(state: LibraryState): Persisted {
  return {
    docs: state.docs,
    folders: state.folders,
    settings: state.settings,
    chats: state.chats,
    seeded: state.seeded,
  };
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

function persist(state: LibraryState) {
  if (typeof window === "undefined") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void idbSet(STORAGE_KEY, snapshot(state)), 250);
}

export const useLibrary = create<LibraryState>((set, get) => {
  const commit = (updater: (s: LibraryState) => Partial<LibraryState>) => {
    set((s) => {
      const next = { ...s, ...updater(s) } as LibraryState;
      persist(next);
      return next;
    });
  };

  return {
    docs: [],
    folders: [],
    settings: DEFAULT_SETTINGS,
    chats: {},
    seeded: false,
    hydrated: false,

    hydrate: async () => {
      if (get().hydrated) return;
      const saved = await idbGet<Persisted>(STORAGE_KEY);
      if (saved) {
        set({
          docs: saved.docs ?? [],
          folders: saved.folders ?? [],
          settings: { ...DEFAULT_SETTINGS, ...(saved.settings ?? {}) },
          chats: saved.chats ?? {},
          seeded: saved.seeded ?? false,
          hydrated: true,
        });
        return;
      }
      set({ hydrated: true });
      try {
        const { buildSampleLibrary } = await import("./sample");
        const docs = await buildSampleLibrary();
        commit(() => ({ docs, seeded: true }));
      } catch {
        commit(() => ({ seeded: true }));
      }
    },

    addDoc: (doc) => commit((s) => ({ docs: [doc, ...s.docs] })),
    addDocs: (docs) => commit((s) => ({ docs: [...docs, ...s.docs] })),
    updateDoc: (id, patch) =>
      commit((s) => ({
        docs: s.docs.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d)),
      })),
    removeDoc: (id) => commit((s) => ({ docs: s.docs.filter((d) => d.id !== id) })),
    trashDoc: (id, trashed) =>
      commit((s) => ({
        docs: s.docs.map((d) => (d.id === id ? { ...d, trashed, updatedAt: Date.now() } : d)),
      })),
    toggleFavorite: (id) =>
      commit((s) => ({
        docs: s.docs.map((d) => (d.id === id ? { ...d, favorite: !d.favorite } : d)),
      })),
    emptyTrash: () => commit((s) => ({ docs: s.docs.filter((d) => !d.trashed) })),

    addFolder: (name) => {
      const folder: Folder = { id: uid("fld"), name, createdAt: Date.now() };
      commit((s) => ({ folders: [...s.folders, folder] }));
      return folder;
    },
    removeFolder: (id) =>
      commit((s) => ({
        folders: s.folders.filter((f) => f.id !== id),
        docs: s.docs.map((d) => (d.folderId === id ? { ...d, folderId: null } : d)),
      })),

    setSettings: (patch) => commit((s) => ({ settings: { ...s.settings, ...patch } })),

    appendChat: (docId, message) =>
      commit((s) => ({ chats: { ...s.chats, [docId]: [...(s.chats[docId] ?? []), message] } })),
    clearChat: (docId) =>
      commit((s) => {
        const chats = { ...s.chats };
        delete chats[docId];
        return { chats };
      }),
  };
});

/** Non-trashed documents, newest first. */
export function selectActiveDocs(state: LibraryState): Doc[] {
  return state.docs.filter((d) => !d.trashed).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function selectStorageUsed(state: LibraryState): number {
  return state.docs.reduce((sum, d) => sum + (d.size || 0), 0);
}

export function docById(docs: Doc[], id: string): Doc | undefined {
  return docs.find((d) => d.id === id);
}

/** Stable, memoised active-doc list — avoids new-array-per-render loops. */
export function useActiveDocs(): Doc[] {
  const docs = useLibrary((s) => s.docs);
  return useMemo(() => docs.filter((d) => !d.trashed).sort((a, b) => b.updatedAt - a.updatedAt), [docs]);
}

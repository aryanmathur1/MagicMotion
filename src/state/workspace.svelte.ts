import { fromStore, get } from "svelte/store";
import { debounce } from "lodash";
import {
  createDefaultProject,
  projectFromJson,
  serializeProject,
  type ProjectDoc,
} from "../io";
import { confirmDialog } from "../lib/dialog";
import { showToast } from "../lib/toast";
import { activePaths, currentFilePath } from "../stores";
import { basename, pathStem } from "../utils/filename";
import type { EditorState } from "./editor.svelte";
import type { ProjectFiles } from "./files.svelte";
import type { Playback } from "./playback.svelte";
import type { Prefs } from "./prefs.svelte";
import type { ProjectSnapshot, ProjectStore } from "./project.svelte";

export const TABS_STORAGE_KEY = "magicmotion_tabs_v1";
const MAX_TABS = 24;

/** One open project. The active tab lives in the ProjectStore; others are parked here. */
export interface Tab {
  id: string;
  name: string;
  filePath: string | null;
  activePaths: string[];
  /** Null while the tab is active. */
  parked: ProjectSnapshot | null;
  selection: string[];
  /** Tab this one was forked from, for the little "forked from" hint. */
  forkedFrom?: string;
}

interface StoredTab {
  id: string;
  name: string;
  filePath: string | null;
  activePaths: string[];
  forkedFrom?: string;
  dirty?: boolean;
  /** Absent for the active tab, which the session snapshot already holds. */
  doc?: unknown;
}

let tabCounter = 0;
const makeTabId = () => `tab-${Date.now().toString(36)}-${++tabCounter}`;

/**
 * Several projects open at once, one per tab. Switching parks the open
 * document together with its undo history, file name and selection, so
 * each tab behaves like its own window.
 */
export class Workspace {
  /** Raw: parked documents must keep their identity (dirty checks compare references). */
  tabs = $state.raw<Tab[]>([]);
  activeId = $state("");

  #project: ProjectStore;
  #editor: EditorState;
  #playback: Playback;
  #files: ProjectFiles;
  #prefs: Prefs;
  #started = $state(false);
  #filePath = fromStore(currentFilePath);

  active = $derived(this.tabs.find((tab) => tab.id === this.activeId));

  constructor(
    project: ProjectStore,
    editor: EditorState,
    playback: Playback,
    files: ProjectFiles,
    prefs: Prefs,
  ) {
    this.#project = project;
    this.#editor = editor;
    this.#playback = playback;
    this.#files = files;
    this.#prefs = prefs;
  }

  /** Call after the session is restored: rebuilds the tabs around it. */
  start() {
    const first: Tab = {
      id: makeTabId(),
      name: "Auto 1",
      filePath: get(currentFilePath),
      activePaths: get(activePaths),
      parked: null,
      selection: [],
    };
    const restored = this.#load();
    if (restored) {
      const activeIndex = restored.findIndex((tab) => tab.parked === null);
      if (activeIndex >= 0) {
        restored[activeIndex] = {
          ...restored[activeIndex],
          filePath: get(currentFilePath),
          activePaths: get(activePaths),
        };
        this.tabs = restored;
        this.activeId = restored[activeIndex].id;
      } else {
        this.tabs = [first, ...restored];
        this.activeId = first.id;
      }
    } else {
      this.tabs = [first];
      this.activeId = first.id;
    }
    // Opening a file over unsaved work puts it in a fresh tab instead.
    this.#files.beforeOpen = () => {
      if (this.#project.dirty) this.newTab({ blank: true });
    };
    this.#started = true;
  }

  isDirty(tab: Tab): boolean {
    if (tab.id === this.activeId) return this.#project.dirty;
    return tab.parked ? tab.parked.doc !== tab.parked.saved : false;
  }

  label(tab: Tab): string {
    const file =
      tab.id === this.activeId ? this.#filePath.current : tab.filePath;
    return pathStem(basename(file)) || tab.name;
  }

  #patch(id: string, patch: Partial<Tab>) {
    this.tabs = this.tabs.map((tab) =>
      tab.id === id ? { ...tab, ...patch } : tab,
    );
  }

  /** Park the open project into its tab. */
  #park() {
    const tab = this.active;
    if (!tab) return;
    this.#playback.pause();
    this.#patch(tab.id, {
      parked: this.#project.snapshot(),
      filePath: get(currentFilePath),
      activePaths: get(activePaths),
      selection: this.#editor.selectedPathIds,
    });
  }

  #unpark(tab: Tab) {
    if (!tab.parked) return;
    this.#project.restore(tab.parked);
    this.#patch(tab.id, { parked: null });
    currentFilePath.set(tab.filePath);
    activePaths.set(tab.activePaths);
    this.activeId = tab.id;
    this.#playback.percent = 0;
    const lines = this.#project.doc.lines;
    this.#editor.select(
      tab.selection.length ? tab.selection : lines[0] ? [lines[0].id] : [],
    );
  }

  switchTo(id: string) {
    if (id === this.activeId) return;
    const tab = this.tabs.find((candidate) => candidate.id === id);
    if (!tab) return;
    this.#park();
    this.#unpark(tab);
  }

  /** Move by `step` tabs, wrapping around. */
  cycle(step: number) {
    const at = this.tabs.findIndex((tab) => tab.id === this.activeId);
    const n = this.tabs.length;
    if (n < 2) return;
    this.switchTo(this.tabs[(((at + step) % n) + n) % n].id);
  }

  #nextName(base = "Auto") {
    const taken = this.tabs.map((tab) => this.label(tab));
    for (let i = 1; ; i++) {
      const name = `${base} ${i}`;
      if (!taken.includes(name)) return name;
    }
  }

  /** Open a new tab, with `doc` or a default project, and switch to it. */
  newTab(
    options: {
      doc?: ProjectDoc;
      name?: string;
      blank?: boolean;
      forkedFrom?: string;
      saved?: boolean;
    } = {},
  ) {
    if (this.tabs.length >= MAX_TABS) {
      showToast(`You can have up to ${MAX_TABS} tabs open.`, "warning");
      return;
    }
    const doc =
      options.doc ??
      createDefaultProject(
        this.#project.doc.robot,
        this.#prefs.settings.fieldMap,
      );
    // A clean parked state; unpark loads it with fresh history.
    const tab: Tab = {
      id: makeTabId(),
      name: options.name ?? this.#nextName(),
      filePath: null,
      activePaths: [],
      parked: {
        doc,
        saved: options.saved === false ? createUnsavedMarker(doc) : doc,
        undo: [],
        redo: [],
      },
      selection: [],
      forkedFrom: options.forkedFrom,
    };
    const at = this.tabs.findIndex((t) => t.id === this.activeId);
    this.#park();
    this.tabs = [
      ...this.tabs.slice(0, at + 1),
      tab,
      ...this.tabs.slice(at + 1),
    ];
    this.#unpark(tab);
  }

  /**
   * Fork a tab into a new scenario: an independent copy you can change
   * without touching the original.
   */
  forkTab(id = this.activeId) {
    const source = this.tabs.find((tab) => tab.id === id);
    if (!source) return;
    const doc =
      source.id === this.activeId ? this.#project.doc : source.parked?.doc;
    if (!doc) return;
    const base = this.label(source).replace(/ · fork( \d+)?$/, "");
    const taken = this.tabs.map((tab) => this.label(tab));
    let name = `${base} · fork`;
    for (let i = 2; taken.includes(name); i++) name = `${base} · fork ${i}`;
    this.newTab({
      doc: structuredClone(doc),
      name,
      forkedFrom: this.label(source),
      saved: false,
    });
    showToast(`Forked "${base}" into a new scenario tab`, "success");
  }

  rename(id: string, name: string) {
    const tab = this.tabs.find((candidate) => candidate.id === id);
    const trimmed = name.trim();
    if (!tab || !trimmed) return;
    // A renamed tab shows its own name rather than the file's.
    this.#patch(id, { name: trimmed, filePath: null });
    if (id === this.activeId) currentFilePath.set(null);
  }

  async close(id: string) {
    const tab = this.tabs.find((candidate) => candidate.id === id);
    if (!tab) return;
    if (
      this.isDirty(tab) &&
      !(await confirmDialog({
        title: `Close "${this.label(tab)}"?`,
        message: "It has unsaved changes, which will be lost.",
        confirmLabel: "Close tab",
        danger: true,
      }))
    ) {
      return;
    }
    const at = this.tabs.findIndex((candidate) => candidate.id === id);
    if (this.tabs.length === 1) {
      // The last tab never goes away; it starts over instead.
      this.#project.load(
        createDefaultProject(
          this.#project.doc.robot,
          this.#prefs.settings.fieldMap,
        ),
      );
      currentFilePath.set(null);
      activePaths.set([]);
      this.#patch(id, { name: "Auto 1" });
      this.#editor.select(
        this.#project.doc.lines[0] ? [this.#project.doc.lines[0].id] : [],
      );
      return;
    }
    if (id === this.activeId) {
      const neighbour = this.tabs[at + 1] ?? this.tabs[at - 1];
      this.#unpark(neighbour);
    }
    this.tabs = this.tabs.filter((candidate) => candidate.id !== id);
  }

  /** Drag-to-reorder. */
  move(id: string, toIndex: number) {
    const from = this.tabs.findIndex((tab) => tab.id === id);
    if (from < 0) return;
    const next = [...this.tabs];
    const [tab] = next.splice(from, 1);
    next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, tab);
    this.tabs = next;
  }

  /** Keep the parked tabs in local storage. Call during component setup. */
  autosave() {
    const save = debounce((stored: StoredTab[]) => {
      try {
        localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(stored));
      } catch (error) {
        console.warn("Couldn't save open tabs:", error);
      }
    }, 750);
    $effect(() => {
      if (!this.#started) return;
      save(
        this.tabs.map((tab) => ({
          id: tab.id,
          name: tab.name,
          filePath: tab.filePath,
          activePaths: tab.activePaths,
          forkedFrom: tab.forkedFrom,
          dirty: tab.parked ? tab.parked.doc !== tab.parked.saved : undefined,
          doc: tab.parked
            ? JSON.parse(serializeProject(tab.parked.doc))
            : undefined,
        })),
      );
    });
    $effect(() => () => save.flush());
  }

  #load(): Tab[] | null {
    try {
      const raw = localStorage.getItem(TABS_STORAGE_KEY);
      if (!raw) return null;
      const stored = JSON.parse(raw) as StoredTab[];
      if (!Array.isArray(stored) || stored.length === 0) return null;
      const tabs: Tab[] = [];
      for (const entry of stored) {
        if (!entry || typeof entry.id !== "string") continue;
        let parked: ProjectSnapshot | null = null;
        if (entry.doc !== undefined) {
          const result = projectFromJson(entry.doc, this.#project.doc.robot);
          if (!result.ok) continue;
          const saved = entry.dirty
            ? createUnsavedMarker(result.doc)
            : result.doc;
          parked = { doc: result.doc, saved, undo: [], redo: [] };
        }
        tabs.push({
          id: entry.id,
          name: String(entry.name || "Auto"),
          filePath: entry.filePath ?? null,
          activePaths: Array.isArray(entry.activePaths)
            ? entry.activePaths
            : [],
          parked,
          selection: [],
          forkedFrom: entry.forkedFrom,
        });
      }
      // Exactly one tab can be the live one.
      let seenActive = false;
      const clean = tabs.filter((tab) => {
        if (tab.parked) return true;
        if (seenActive) return false;
        seenActive = true;
        return true;
      });
      return clean.length ? clean : null;
    } catch (error) {
      console.warn("Couldn't restore open tabs:", error);
      return null;
    }
  }
}

/** A stand-in "last saved" document, so a tab reads as having unsaved changes. */
function createUnsavedMarker(doc: ProjectDoc): ProjectDoc {
  return { ...doc };
}

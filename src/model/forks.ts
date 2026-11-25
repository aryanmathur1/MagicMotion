import type { ProjectDoc } from "../io/project";
import type { AtomicPath, Path } from "../types";
import {
  atomicSegments,
  findSegmentById,
  replaceSegment,
} from "../utils/pathTraversal";
import type { Command } from "./commands";

/**
 * Path forks: one segment of the auto with several alternative versions
 * ("variants"). Exactly one variant is live at a time and it is the copy in
 * `doc.lines`, so playback, collisions and code export only ever see the
 * active choice. The inactive variants wait in `doc.forks`.
 */
export interface PathVariant {
  id: string;
  name: string;
  /** The variant's segment. Stale for the active variant; `doc.lines` wins. */
  path: AtomicPath;
}

export interface PathFork {
  activeId: string;
  variants: PathVariant[];
}

export type ForkMap = Record<string, PathFork>;

let variantCounter = 0;
function makeVariantId(): string {
  variantCounter += 1;
  return `variant-${Date.now().toString(36)}-${variantCounter}`;
}

/** "Variant A", "Variant B", … skipping names already taken. */
function nextVariantName(fork: PathFork | undefined): string {
  const taken = new Set(fork?.variants.map((variant) => variant.name));
  for (let i = 0; i < 26 * 4; i++) {
    const letter = String.fromCharCode(65 + (i % 26));
    const name = `Variant ${letter}${i >= 26 ? Math.floor(i / 26) + 1 : ""}`;
    if (!taken.has(name)) return name;
  }
  return `Variant ${(fork?.variants.length ?? 0) + 1}`;
}

const clonePath = <T extends Path>(path: T): T => structuredClone(path);

export function forkOf(
  doc: ProjectDoc,
  lineId: string | null,
): PathFork | null {
  if (!lineId) return null;
  return doc.forks?.[lineId] ?? null;
}

/** Every variant, with the active one's path read from the live document. */
export function variantsOf(doc: ProjectDoc, lineId: string): PathVariant[] {
  const fork = forkOf(doc, lineId);
  const live = findSegmentById(doc.lines, lineId);
  if (!fork || !live) return [];
  return fork.variants.map((variant) =>
    variant.id === fork.activeId ? { ...variant, path: live } : variant,
  );
}

/** The forks with every active variant brought up to date, for saving. */
export function syncedForks(doc: ProjectDoc): ForkMap | undefined {
  if (!doc.forks) return undefined;
  const out: ForkMap = {};
  for (const [lineId, fork] of Object.entries(doc.forks)) {
    if (!findSegmentById(doc.lines, lineId)) continue;
    out[lineId] = { ...fork, variants: variantsOf(doc, lineId) };
  }
  return Object.keys(out).length ? out : undefined;
}

function withForks(doc: ProjectDoc, forks: ForkMap): ProjectDoc {
  const next = { ...doc };
  if (Object.keys(forks).length) next.forks = forks;
  else delete next.forks;
  return next;
}

/**
 * Copy the segment into a new variant and make the copy live, so edits from
 * here on change only the new scenario. The first fork also keeps the
 * existing segment as "Original".
 */
export const forkPath =
  (lineId: string, name?: string): Command =>
  (doc) => {
    const live = findSegmentById(doc.lines, lineId);
    if (!live) return doc;
    const existing = forkOf(doc, lineId);
    const variants = existing
      ? variantsOf(doc, lineId)
      : [{ id: makeVariantId(), name: "Original", path: clonePath(live) }];
    const fork: PathFork = existing ?? { activeId: variants[0].id, variants };
    const created: PathVariant = {
      id: makeVariantId(),
      name: name?.trim() || nextVariantName({ ...fork, variants }),
      path: clonePath(live),
    };
    return withForks(doc, {
      ...doc.forks,
      [lineId]: { activeId: created.id, variants: [...variants, created] },
    });
  };

/** Make another variant live, parking the current one. */
export const switchVariant =
  (lineId: string, variantId: string): Command =>
  (doc) => {
    const fork = forkOf(doc, lineId);
    if (!fork || fork.activeId === variantId) return doc;
    const variants = variantsOf(doc, lineId);
    const target = variants.find((variant) => variant.id === variantId);
    if (!target) return doc;
    // The live copy keeps the segment id so the sequence still points at it.
    const lines = replaceSegment(doc.lines, lineId, () => ({
      ...clonePath(target.path),
      id: lineId,
    }));
    return withForks(
      { ...doc, lines },
      { ...doc.forks, [lineId]: { activeId: variantId, variants } },
    );
  };

/** Step to the next (or previous) variant of a forked segment. */
export const cycleVariant =
  (lineId: string, step = 1): Command =>
  (doc) => {
    const fork = forkOf(doc, lineId);
    if (!fork || fork.variants.length < 2) return doc;
    const at = fork.variants.findIndex((v) => v.id === fork.activeId);
    const n = fork.variants.length;
    const next = fork.variants[(((at + step) % n) + n) % n];
    return switchVariant(lineId, next.id)(doc);
  };

export const renameVariant =
  (lineId: string, variantId: string, name: string): Command =>
  (doc) => {
    const fork = forkOf(doc, lineId);
    if (!fork) return doc;
    return withForks(doc, {
      ...doc.forks,
      [lineId]: {
        ...fork,
        variants: fork.variants.map((variant) =>
          variant.id === variantId ? { ...variant, name } : variant,
        ),
      },
    });
  };

/**
 * Drop a variant. Deleting the live one switches to a neighbour first; when
 * only one variant would remain the fork dissolves into a plain segment.
 */
export const deleteVariant =
  (lineId: string, variantId: string): Command =>
  (doc) => {
    let fork = forkOf(doc, lineId);
    if (!fork) return doc;
    if (fork.activeId === variantId) {
      const at = fork.variants.findIndex((v) => v.id === variantId);
      const neighbour = fork.variants[at + 1] ?? fork.variants[at - 1];
      if (!neighbour) return doc;
      doc = switchVariant(lineId, neighbour.id)(doc);
      fork = forkOf(doc, lineId)!;
    }
    const variants = fork.variants.filter((v) => v.id !== variantId);
    const forks = { ...doc.forks };
    if (variants.length <= 1) delete forks[lineId];
    else forks[lineId] = { ...fork, variants };
    return withForks(doc, forks);
  };

/** Keep the live variant and forget the others. */
export const commitVariant =
  (lineId: string): Command =>
  (doc) => {
    if (!forkOf(doc, lineId)) return doc;
    const forks = { ...doc.forks };
    delete forks[lineId];
    return withForks(doc, forks);
  };

/** Forget forks whose segment no longer exists. */
export function pruneForks(doc: ProjectDoc): ProjectDoc {
  if (!doc.forks) return doc;
  const ids = new Set(atomicSegments(doc.lines).map((line) => line.id));
  const kept = Object.entries(doc.forks).filter(([id]) => ids.has(id));
  if (kept.length === Object.keys(doc.forks).length) return doc;
  return withForks(doc, Object.fromEntries(kept));
}

/** Read forks from a saved file, dropping anything malformed. */
export function normalizeForks(
  input: unknown,
  lines: Path[],
  normalizeSegment: (raw: unknown, id: string) => AtomicPath | null,
): ForkMap | undefined {
  if (!input || typeof input !== "object") return undefined;
  const out: ForkMap = {};
  for (const [lineId, raw] of Object.entries(
    input as Record<string, unknown>,
  )) {
    if (!findSegmentById(lines, lineId) || !raw || typeof raw !== "object") {
      continue;
    }
    const { activeId, variants } = raw as Partial<PathFork>;
    if (!Array.isArray(variants)) continue;
    const clean: PathVariant[] = [];
    for (const variant of variants) {
      if (!variant || typeof variant !== "object") continue;
      const path = normalizeSegment(variant.path, lineId);
      if (!path || typeof variant.id !== "string") continue;
      clean.push({
        id: variant.id,
        name: typeof variant.name === "string" ? variant.name : "Variant",
        path,
      });
    }
    if (clean.length < 2) continue;
    out[lineId] = {
      activeId: clean.some((v) => v.id === activeId) ? activeId! : clean[0].id,
      variants: clean,
    };
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * A scenario is every variant that shares a name across forks ("Normal",
 * "Alternate", …). Choosing one switches each fork that has it at once, so an
 * alternate auto that changes several connected paths flips as one.
 */
export interface Scenario {
  name: string;
  /** Forked segments that have a variant with this name. */
  lineIds: string[];
  /** Every one of those forks currently drives this variant. */
  active: boolean;
}

export function scenariosOf(doc: ProjectDoc): Scenario[] {
  const byName = new Map<string, Scenario>();
  for (const [lineId, fork] of Object.entries(doc.forks ?? {})) {
    if (!findSegmentById(doc.lines, lineId)) continue;
    for (const variant of fork.variants) {
      const scenario = byName.get(variant.name) ?? {
        name: variant.name,
        lineIds: [],
        active: true,
      };
      scenario.lineIds.push(lineId);
      if (fork.activeId !== variant.id) scenario.active = false;
      byName.set(variant.name, scenario);
    }
  }
  return [...byName.values()];
}

/** Switch every fork that has a variant called `name` to it. */
export const applyScenario =
  (name: string): Command =>
  (doc) => {
    let next = doc;
    for (const [lineId, fork] of Object.entries(doc.forks ?? {})) {
      const variant = fork.variants.find((v) => v.name === name);
      if (variant) next = switchVariant(lineId, variant.id)(next);
    }
    return next;
  };

/** Step through scenarios in order, for a keyboard shortcut. */
export const cycleScenario =
  (step = 1): Command =>
  (doc) => {
    const scenarios = scenariosOf(doc);
    if (scenarios.length < 2) return doc;
    const at = scenarios.findIndex((scenario) => scenario.active);
    const n = scenarios.length;
    const next = scenarios[(((Math.max(at, 0) + step) % n) + n) % n];
    return applyScenario(next.name)(doc);
  };

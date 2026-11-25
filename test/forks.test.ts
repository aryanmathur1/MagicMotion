import { describe, expect, it } from "vitest";
import {
  createDefaultProject,
  parseProject,
  serializeProject,
} from "../src/io";
import { addSegment, removePath, updatePoint } from "../src/model/commands";
import {
  commitVariant,
  cycleVariant,
  deleteVariant,
  forkOf,
  forkPath,
  switchVariant,
  variantsOf,
} from "../src/model/forks";
import { MIRROR_AXIS, mirrorProject } from "../src/model/mirror";
import { ProjectStore } from "../src/state/project.svelte";
import { createSegment } from "../src/utils/normalize";
import { findSegmentById, groupPaths } from "../src/utils/pathTraversal";
import { DEFAULT_ROBOT } from "./support/fixtures";

function store() {
  return new ProjectStore(createDefaultProject(DEFAULT_ROBOT, "biobuzz.webp"));
}

const endOf = (project: ProjectStore, id: string) =>
  findSegmentById(project.doc.lines, id)!.endPoint;

describe("path forks", () => {
  it("forks a segment, edits only the new variant, and switches back", () => {
    const project = store();
    const id = project.doc.lines[0].id;
    const originalX = endOf(project, id).x;

    project.apply(forkPath(id));
    const fork = forkOf(project.doc, id)!;
    expect(fork.variants.map((v) => v.name)).toEqual(["Original", "Variant A"]);
    expect(fork.activeId).toBe(fork.variants[1].id);

    project.apply(
      updatePoint({ kind: "path", lineId: id, index: 0 }, { x: 5 }),
    );
    expect(endOf(project, id).x).toBe(5);

    project.apply(switchVariant(id, fork.variants[0].id));
    expect(endOf(project, id).x).toBe(originalX);
    // The segment keeps its id so the sequence still drives it.
    expect(project.doc.sequence).toContainEqual({ kind: "path", lineId: id });

    project.apply(cycleVariant(id));
    expect(endOf(project, id).x).toBe(5);
  });

  it("undoes a variant switch", () => {
    const project = store();
    const id = project.doc.lines[0].id;
    project.apply(forkPath(id));
    project.apply(
      updatePoint({ kind: "path", lineId: id, index: 0 }, { x: 7 }),
    );
    project.apply(cycleVariant(id));
    expect(endOf(project, id).x).not.toBe(7);
    project.undo();
    expect(endOf(project, id).x).toBe(7);
  });

  it("dissolves the fork when only one variant is left", () => {
    const project = store();
    const id = project.doc.lines[0].id;
    project.apply(forkPath(id));
    project.apply(
      updatePoint({ kind: "path", lineId: id, index: 0 }, { x: 9 }),
    );
    const active = forkOf(project.doc, id)!.activeId;
    project.apply(deleteVariant(id, active));
    expect(forkOf(project.doc, id)).toBeNull();
    expect(endOf(project, id).x).not.toBe(9);
  });

  it("keeps the live variant when committing", () => {
    const project = store();
    const id = project.doc.lines[0].id;
    project.apply(forkPath(id));
    project.apply(
      updatePoint({ kind: "path", lineId: id, index: 0 }, { x: 11 }),
    );
    project.apply(commitVariant(id));
    expect(project.doc.forks).toBeUndefined();
    expect(endOf(project, id).x).toBe(11);
  });

  it("forgets forks of deleted segments", () => {
    const project = store();
    project.apply(addSegment(createSegment(30, 30)));
    const id = project.doc.lines[0].id;
    project.apply(forkPath(id));
    project.apply(removePath(id));
    expect(project.doc.forks).toBeUndefined();
  });

  it("round-trips through a saved file with the live variant synced", () => {
    const project = store();
    const id = project.doc.lines[0].id;
    project.apply(forkPath(id));
    project.apply(
      updatePoint({ kind: "path", lineId: id, index: 0 }, { x: 13 }),
    );

    const result = parseProject(serializeProject(project.doc), DEFAULT_ROBOT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const variants = variantsOf(result.doc, id);
    expect(variants).toHaveLength(2);
    expect(variants[1].path.endPoint.x).toBe(13);
    expect(result.doc.forks![id].activeId).toBe(variants[1].id);
  });

  it("mirrors parked variants along with the live paths", () => {
    const project = store();
    const id = project.doc.lines[0].id;
    project.apply(forkPath(id));
    const parked = forkOf(project.doc, id)!.variants[0];
    const mirrored = mirrorProject(project.doc);
    expect(mirrored.forks![id].variants[0].path.endPoint.x).toBeCloseTo(
      2 * MIRROR_AXIS - parked.path.endPoint.x,
    );
  });
});

describe("bug fixes", () => {
  it("removes a group once its last child is deleted", () => {
    const project = store();
    project.apply(addSegment(createSegment(30, 30)));
    const [a, b] = project.doc.lines;
    project.apply((doc) => ({ ...doc, lines: groupPaths(doc.lines, [b.id]) }));
    project.apply(removePath(b.id));
    expect(project.doc.lines.map((line) => line.id)).toEqual([a.id]);
  });
});

describe("scenarios", () => {
  it("switches every fork sharing a variant name at once", async () => {
    const { applyScenario, scenariosOf, renameVariant } =
      await import("../src/model/forks");
    const project = store();
    project.apply(addSegment(createSegment(30, 30)));
    const [a, b] = project.doc.lines.map((line) => line.id);
    for (const id of [a, b]) {
      project.apply(forkPath(id, "Alternate"));
      const fork = forkOf(project.doc, id)!;
      project.apply(renameVariant(id, fork.variants[0].id, "Normal"));
      project.apply(
        updatePoint({ kind: "path", lineId: id, index: 0 }, { x: 70 }),
      );
    }
    expect(scenariosOf(project.doc).map((s) => [s.name, s.active])).toEqual([
      ["Normal", false],
      ["Alternate", true],
    ]);
    project.apply(applyScenario("Normal"));
    expect(endOf(project, a).x).not.toBe(70);
    expect(endOf(project, b).x).not.toBe(70);
    expect(scenariosOf(project.doc)[0].active).toBe(true);
    project.apply(applyScenario("Alternate"));
    expect(endOf(project, a).x).toBe(70);
    expect(endOf(project, b).x).toBe(70);
  });
});

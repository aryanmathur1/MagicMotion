<script lang="ts">
  import { PanelRightClose, Plus, RotateCcw } from "@lucide/svelte";
  import { getDefaultShapes } from "../config/defaults";
  import { createTriangle } from "../utils";
  import { atomicSegments } from "../utils/pathTraversal";
  import { setShapes } from "../model/commands";
  import { useEditor } from "../state/editor.svelte";
  import { useProject } from "../state/project.svelte";
  import { usePlayback } from "../state/playback.svelte";
  import type { Overlays } from "../state/overlays.svelte";
  import type { Prefs } from "../state/prefs.svelte";
  import IconButton from "../lib/components/ui/IconButton.svelte";
  import PathTree from "./layers/PathTree.svelte";
  import ForksViewer from "./layers/ForksViewer.svelte";
  import ObstacleList from "./layers/ObstacleList.svelte";
  import OverlayList from "./layers/OverlayList.svelte";
  import DocumentInspector from "./inspector/DocumentInspector.svelte";
  import GroupInspector from "./inspector/GroupInspector.svelte";
  import ObstacleInspector from "./inspector/ObstacleInspector.svelte";
  import PathInspector from "./inspector/PathInspector.svelte";
  import SelectionInspector from "./inspector/SelectionInspector.svelte";
  import { DECK_TITLES, type DeckView } from "./deck";

  interface Props {
    view: DeckView;
    prefs: Prefs;
    overlays: Overlays;
    hidden?: boolean;
    onHide: () => void;
  }

  let { view, prefs, overlays, hidden = false, onHide }: Props = $props();

  const project = useProject();
  const editor = useEditor();
  const playback = usePlayback();

  let settings = $derived(prefs.settings);
  let heading = $derived(DECK_TITLES[view]);
  let selectedGroup = $derived(
    editor.selectedPath?.kind === "compound" ? editor.selectedPath : null,
  );
  let several = $derived(editor.selectedPathIds.length > 1);
  let selectionTitle = $derived(
    editor.selectedShape
      ? "Obstacle"
      : several
        ? `${editor.selectedPathIds.length} selected`
        : selectedGroup
          ? selectedGroup.name || "Group"
          : editor.selectedLine
            ? editor.pathListItems
                .flatMap(function flat(item): { id: string; name: string }[] {
                  return item.kind === "compound"
                    ? item.children.flatMap(flat)
                    : [item];
                })
                .find((item) => item.id === editor.selectedLineId)?.name ||
              "Path"
            : "",
  );
  let pathCount = $derived(atomicSegments(project.doc.lines).length);

  function addObstacle() {
    const shape = createTriangle();
    project.apply(setShapes([...project.doc.shapes, shape]));
    editor.selectShape(shape.id);
  }
</script>

<aside
  class={["mm-deck", hidden && "pointer-events-none invisible"]}
  aria-label={heading.title}
>
  <header class="mm-deck-head">
    <div class="flex min-w-0 flex-col gap-1">
      <span class="mm-label">{heading.eyebrow}</span>
      <h2 class="mm-display text-2xl text-heading">{heading.title}</h2>
    </div>
    <div class="flex items-center gap-1">
      {#if view === "paths"}
        <button
          type="button"
          class="mm-cta flex h-8 items-center gap-1 rounded-md px-2.5 text-xs"
          title="Add path (W)"
          aria-label="Add path"
          onclick={() => editor.addPath()}
        >
          <Plus class="size-3.5" /> Path
        </button>
      {:else if view === "obstacles"}
        <IconButton
          label="Reset obstacles to field default"
          onclick={() =>
            project.apply(setShapes(getDefaultShapes(settings.fieldMap)))}
        >
          <RotateCcw />
        </IconButton>
        <IconButton label="Add obstacle" onclick={addObstacle}>
          <Plus />
        </IconButton>
      {/if}
      <IconButton label="Hide panel" onclick={onHide}>
        <PanelRightClose />
      </IconButton>
    </div>
  </header>

  <div class="mm-deck-body">
    {#if view === "paths"}
      <section class="flex max-h-[34vh] shrink-0 flex-col">
        <div class="mb-1 flex items-baseline justify-between px-1">
          <span class="mm-label">Sequence</span>
          <span class="font-mono text-[11px] text-body"
            >{pathCount} path{pathCount === 1 ? "" : "s"} · {playback.duration.toFixed(
              2,
            )}s</span
          >
        </div>
        <div class="min-h-0 overflow-y-auto pr-1">
          <PathTree />
        </div>
      </section>

      <section class="mm-deck-section">
        {#if selectionTitle}
          <div class="mb-2 flex items-baseline gap-2">
            <span class="mm-label">Editing</span>
            {#if !editor.selectedLine || several}
              <span class="truncate text-sm font-bold text-heading"
                >{selectionTitle}</span
              >
            {/if}
          </div>
        {/if}
        {#if editor.selectedShape}
          <ObstacleInspector shape={editor.selectedShape} />
        {:else if several}
          <SelectionInspector />
        {:else if selectedGroup}
          <GroupInspector group={selectedGroup} />
        {:else if editor.selectedLine}
          <PathInspector line={editor.selectedLine} {settings} />
        {:else}
          <p class="px-1 text-sm text-body">
            Select a path on the field or in the sequence to edit it.
          </p>
        {/if}
      </section>
    {:else if view === "forks"}
      <ForksViewer {settings} />
    {:else if view === "robot"}
      {@const pose = playback.robotPose}
      <div
        class="mb-4 grid grid-cols-4 gap-px overflow-hidden rounded-md border border-border bg-border"
      >
        {#each [{ label: "X", value: pose.x.toFixed(1) }, { label: "Y", value: pose.y.toFixed(1) }, { label: "Head", value: `${pose.heading.toFixed(0)}°` }, { label: "t", value: pose.t?.toFixed(2) ?? "–" }] as readout (readout.label)}
          <div class="flex flex-col gap-0.5 bg-surface px-2 py-2">
            <span class="mm-label">{readout.label}</span>
            <span class="font-mono text-sm text-heading tabular-nums"
              >{readout.value}</span
            >
          </div>
        {/each}
      </div>
      <DocumentInspector {prefs} />
    {:else if view === "overlays"}
      <p class="mb-3 px-1 text-xs leading-relaxed text-body">
        Show other saved autos on the field at the same time, to check they
        don't cross your alliance partner's.
      </p>
      <OverlayList {overlays} />
    {:else if view === "obstacles"}
      <ObstacleList />
      {#if editor.selectedShape}
        <section class="mm-deck-section">
          <ObstacleInspector shape={editor.selectedShape} />
        </section>
      {/if}
    {/if}
  </div>
</aside>

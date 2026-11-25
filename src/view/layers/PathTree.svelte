<script lang="ts">
  import { ChevronDown, GitBranch } from "@lucide/svelte";
  import { cycleVariant } from "../../model/forks";
  import type { PathListItem } from "../../types";
  import { useEditor } from "../../state/editor.svelte";
  import { usePlayback } from "../../state/playback.svelte";
  import { useProject } from "../../state/project.svelte";
  import { atomicSegments, findPathById } from "../../utils/pathTraversal";

  const project = useProject();
  const editor = useEditor();
  const playback = usePlayback();

  /** Groups the user has folded away, keyed by id. */
  let collapsed: Record<string, boolean> = $state({});

  /** The row being dragged, and where it would land. */
  let draggingId: string | null = $state(null);
  let dropTargetId: string | null = $state(null);
  let dropPosition: "before" | "after" = $state("before");

  let collisionCounts = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const { lineId } of playback.collisions) {
      if (lineId) counts[lineId] = (counts[lineId] ?? 0) + 1;
    }
    return counts;
  });

  /** Each segment's place in the driving order, numbered from 1. */
  let numberOf = $derived(
    Object.fromEntries(
      atomicSegments(project.doc.lines).map((line, i) => [line.id, i + 1]),
    ),
  );
  /** Seconds each segment takes to drive. */
  let timeOf = $derived.by(() => {
    const out: Record<string, number> = {};
    for (const event of playback.prediction.timeline) {
      if (event.type === "travel" && event.lineId) {
        out[event.lineId] = (out[event.lineId] ?? 0) + event.duration;
      }
    }
    return out;
  });

  function colorOf(id: string) {
    const path = findPathById(project.doc.lines, id);
    return path?.kind === "atomic" ? path.color : undefined;
  }

  function select(event: MouseEvent, id: string) {
    editor.selectFromList(id, {
      additive: event.metaKey || event.ctrlKey,
      range: event.shiftKey,
    });
  }

  function onDragStart(event: DragEvent, id: string) {
    draggingId = id;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      // Firefox requires data to be set for a drag to start at all.
      event.dataTransfer.setData("text/plain", id);
    }
  }

  function onDragOver(event: DragEvent, id: string) {
    if (!draggingId || draggingId === id) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    // Drop above or below the hovered row depending on which half is over.
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    dropTargetId = id;
    dropPosition =
      event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
  }

  function onDrop(event: DragEvent, id: string) {
    event.preventDefault();
    event.stopPropagation();
    const source = draggingId;
    const position = dropPosition;
    resetDrag();
    if (source && source !== id) editor.reorderPath(source, id, position);
  }

  function resetDrag() {
    draggingId = null;
    dropTargetId = null;
  }
</script>

{#snippet row(item: PathListItem, depth: number)}
  {@const selected = editor.selectedPathIds.includes(item.id)}
  {@const primary = editor.primarySelectedId === item.id}
  {@const count = collisionCounts[item.id]}
  {@const color = colorOf(item.id) ?? "var(--body)"}
  <div
    class={[
      "mm-seq-row group",
      selected && "mm-seq-row--selected",
      primary && "mm-seq-row--primary",
      draggingId === item.id && "opacity-40",
      dropTargetId === item.id &&
        (dropPosition === "before"
          ? "shadow-[inset_0_2px_0_0_var(--label)]"
          : "shadow-[inset_0_-2px_0_0_var(--label)]"),
    ]}
    style={`margin-left: ${depth * 0.9}rem; --row-color: ${color};`}
    draggable="true"
    role="treeitem"
    aria-selected={selected}
    tabindex="-1"
    ondragstart={(event) => onDragStart(event, item.id)}
    ondragover={(event) => onDragOver(event, item.id)}
    ondrop={(event) => onDrop(event, item.id)}
    ondragend={resetDrag}
  >
    {#if item.kind === "compound"}
      <button
        type="button"
        class="mm-seq-num text-body hover:text-heading"
        aria-label={collapsed[item.id] ? "Expand group" : "Collapse group"}
        aria-expanded={!collapsed[item.id]}
        onclick={() => (collapsed[item.id] = !collapsed[item.id])}
      >
        <ChevronDown
          class={[
            "size-3.5 transition-transform",
            collapsed[item.id] && "-rotate-90",
          ]}
        />
      </button>
    {:else}
      <span class="mm-seq-num"
        >{String(numberOf[item.id] ?? 0).padStart(2, "0")}</span
      >
    {/if}
    <button
      type="button"
      class="flex min-w-0 flex-1 flex-col items-start gap-0.5 py-1.5 text-left"
      onclick={(event) => select(event, item.id)}
    >
      <span class="mm-seq-name">{item.name}</span>
      <span class="mm-seq-meta">
        {#if item.kind === "compound"}
          group · {item.children.length} paths
        {:else}
          → {item.x}, {item.y}{#if timeOf[item.id] !== undefined}
            · {timeOf[item.id].toFixed(2)}s{/if}
        {/if}
      </span>
    </button>
    <div class="flex shrink-0 items-center gap-1 pr-2">
      {#if item.kind === "atomic" && project.doc.forks?.[item.id]}
        {@const fork = project.doc.forks[item.id]}
        {@const at = fork.variants.findIndex((v) => v.id === fork.activeId)}
        <button
          type="button"
          class="mm-variant-badge flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-[10px] leading-none"
          title={`${fork.variants[at]?.name ?? "Variant"} — click to switch variant (${at + 1} of ${fork.variants.length})`}
          onclick={(event) => {
            event.stopPropagation();
            project.apply(cycleVariant(item.id, event.shiftKey ? -1 : 1));
          }}
        >
          <GitBranch class="size-2.5" />
          {fork.variants[at]?.name ?? "?"}
        </button>
      {/if}
      {#if count}
        <span
          class="rounded-sm bg-danger px-1.5 py-0.5 text-[10px] leading-none font-semibold text-white"
          title={`${count} collision${count === 1 ? "" : "s"}`}
        >
          {count}
        </span>
      {/if}
    </div>
  </div>
  {#if item.kind === "compound" && !collapsed[item.id]}
    {#each item.children as child (child.id)}
      {@render row(child, depth + 1)}
    {/each}
  {/if}
{/snippet}

<div
  class="flex flex-col gap-1"
  role="tree"
  tabindex="-1"
  aria-label="Paths"
  ondragend={resetDrag}
>
  {#each editor.pathListItems as item (item.id)}
    {@render row(item, 0)}
  {/each}
  {#if editor.pathListItems.length === 0}
    <p class="px-2 py-1 text-xs text-body">No paths yet.</p>
  {/if}
</div>

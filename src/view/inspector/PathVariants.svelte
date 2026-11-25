<script lang="ts">
  import { Check, GitBranch, GitFork, Trash2 } from "@lucide/svelte";
  import { tick } from "svelte";
  import type { AtomicPath, Settings } from "../../types";
  import {
    commitVariant,
    deleteVariant,
    forkOf,
    forkPath,
    renameVariant,
    switchVariant,
    variantsOf,
  } from "../../model/forks";
  import { replaceSegment } from "../../utils/pathTraversal";
  import { calculateVisualizationPathTime } from "../../utils/timeCalculator";
  import { useProject } from "../../state/project.svelte";
  import IconButton from "../../lib/components/ui/IconButton.svelte";
  import Button from "../../lib/components/ui/Button.svelte";
  import { labelClass } from "../../lib/components/ui/styles";

  interface Props {
    line: AtomicPath;
    settings: Settings;
  }

  let { line, settings }: Props = $props();

  const project = useProject();

  let fork = $derived(forkOf(project.doc, line.id));
  let variants = $derived(fork ? variantsOf(project.doc, line.id) : []);

  /** Whole-auto time with each variant swapped in, to compare scenarios. */
  let times = $derived.by(() => {
    const doc = project.doc;
    return variants.map((variant) => {
      const lines = replaceSegment(doc.lines, line.id, () => ({
        ...variant.path,
        id: line.id,
      }));
      return calculateVisualizationPathTime(
        doc.startPoint,
        lines,
        settings,
        doc.sequence,
      ).totalTime;
    });
  });
  let fastest = $derived(times.length ? Math.min(...times) : 0);

  let editingId: string | null = $state(null);
  let draft = $state("");

  async function beginRename(id: string, name: string) {
    editingId = id;
    draft = name;
    await tick();
    const input = document.getElementById(`variant-name-${id}`);
    if (input instanceof HTMLInputElement) input.select();
  }

  function endRename(commit: boolean) {
    if (editingId && commit && draft.trim()) {
      project.apply(renameVariant(line.id, editingId, draft.trim()));
    }
    editingId = null;
  }
</script>

<div
  class="mm-variants flex flex-col gap-2 rounded-xl border border-border p-2.5"
>
  <div class="flex items-center justify-between gap-2">
    <span class={[labelClass, "flex items-center gap-1.5"]}>
      <GitBranch class="size-3.5 text-gold" />
      Variants
      {#if fork}
        <span class="font-mono text-[10px] opacity-70">{variants.length}</span>
      {/if}
    </span>
    <Button
      size="sm"
      variant="ghost"
      title="Copy this path into a new variant you can edit freely (⇧V)"
      onclick={() => project.apply(forkPath(line.id))}
    >
      <GitFork class="size-3.5" /> Fork path
    </Button>
  </div>

  {#if !fork}
    <p class="text-xs leading-relaxed text-body">
      Fork this path to try a different route for just this segment. Switch
      between variants to see how each changes the whole auto (press
      <kbd class="mm-kbd">V</kbd> to cycle).
    </p>
  {:else}
    <ul
      class="flex flex-col gap-1"
      role="radiogroup"
      aria-label="Path variants"
    >
      {#each variants as variant, i (variant.id)}
        {@const active = variant.id === fork.activeId}
        <li
          class={[
            "group flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs transition",
            active
              ? "border-primary/60 bg-primary/12 text-heading"
              : "border-transparent text-body hover:bg-primary/6",
          ]}
        >
          <button
            type="button"
            role="radio"
            aria-checked={active}
            class="flex min-w-0 flex-1 items-center gap-2 text-left"
            onclick={() => project.apply(switchVariant(line.id, variant.id))}
            ondblclick={() => beginRename(variant.id, variant.name)}
            title="Click to drive this variant · double-click to rename"
          >
            <span
              class={[
                "grid size-3.5 shrink-0 place-items-center rounded-full border",
                active ? "border-primary bg-primary" : "border-body/50",
              ]}
            >
              {#if active}<span class="size-1.5 rounded-full bg-white"
                ></span>{/if}
            </span>
            {#if editingId === variant.id}
              <input
                id={`variant-name-${variant.id}`}
                class="w-full min-w-0 rounded bg-base px-1 py-0.5 text-xs text-heading outline-none ring-1 ring-primary"
                bind:value={draft}
                onclick={(event) => event.stopPropagation()}
                onkeydown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") endRename(true);
                  if (event.key === "Escape") endRename(false);
                }}
                onblur={() => endRename(true)}
              />
            {:else}
              <span class="truncate">{variant.name}</span>
            {/if}
          </button>
          <span
            class={[
              "font-mono text-[10px] tabular-nums",
              times[i] === fastest && variants.length > 1
                ? "text-success"
                : "opacity-70",
            ]}
            title="Whole auto time with this variant"
          >
            {times[i]?.toFixed(2)}s
          </span>
          <IconButton
            label={`Delete ${variant.name}`}
            size="sm"
            class="opacity-0 group-hover:opacity-100 hover:text-danger!"
            onclick={() => project.apply(deleteVariant(line.id, variant.id))}
          >
            <Trash2 />
          </IconButton>
        </li>
      {/each}
    </ul>
    <Button
      size="sm"
      variant="ghost"
      title="Keep the active variant and discard the others"
      onclick={() => project.apply(commitVariant(line.id))}
    >
      <Check class="size-3.5" /> Keep active, drop others
    </Button>
  {/if}
</div>

<script lang="ts">
  import { GitBranch } from "@lucide/svelte";
  import type { Settings } from "../../types";
  import {
    applyScenario,
    scenariosOf,
    switchVariant,
    variantsOf,
  } from "../../model/forks";
  import { calculateVisualizationPathTime } from "../../utils/timeCalculator";
  import { useEditor } from "../../state/editor.svelte";
  import { useProject } from "../../state/project.svelte";

  interface Props {
    settings: Settings;
  }

  let { settings }: Props = $props();

  const project = useProject();
  const editor = useEditor();

  let scenarios = $derived(scenariosOf(project.doc));

  /** Whole-auto time for each scenario, to compare them at a glance. */
  let scenarioTimes = $derived.by(() =>
    scenarios.map((scenario) => {
      const doc = applyScenario(scenario.name)(project.doc);
      return calculateVisualizationPathTime(
        doc.startPoint,
        doc.lines,
        settings,
        doc.sequence,
      ).totalTime;
    }),
  );
  let fastest = $derived(scenarioTimes.length ? Math.min(...scenarioTimes) : 0);

  /** Forked paths in the order they're driven. */
  let forked = $derived.by(() => {
    const items = editor.pathListItems.flatMap(function flat(item): {
      id: string;
      name: string;
    }[] {
      return item.kind === "compound"
        ? item.children.flatMap(flat)
        : [{ id: item.id, name: item.name }];
    });
    return items
      .filter((item) => project.doc.forks?.[item.id])
      .map((item) => ({
        ...item,
        fork: project.doc.forks![item.id],
        variants: variantsOf(project.doc, item.id),
      }));
  });
</script>

{#if forked.length === 0}
  <div class="flex flex-col gap-2 px-1 pb-1 text-xs leading-relaxed text-body">
    <p>
      No forks yet. Select a path and press <kbd class="mm-kbd">⇧V</kbd> (or
      <span class="text-heading">Fork path</span> in the inspector) to make an alternate
      version of it.
    </p>
    <p>
      Give variants on different paths the same name and they become a
      <span class="text-heading">scenario</span> you can switch in one click.
    </p>
  </div>
{:else}
  <div class="flex flex-col gap-3 px-1">
    {#if scenarios.length > 1}
      <div class="flex flex-col gap-1.5">
        <span class="mm-label">Scenarios</span>
        <div class="grid gap-1" role="radiogroup" aria-label="Scenarios">
          {#each scenarios as scenario, i (scenario.name)}
            <button
              type="button"
              role="radio"
              aria-checked={scenario.active}
              class={[
                "flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition",
                scenario.active
                  ? "border-primary bg-raised text-heading"
                  : "border-border text-body hover:border-body/60 hover:text-heading",
              ]}
              title={`Drive "${scenario.name}" on ${scenario.lineIds.length} path${scenario.lineIds.length === 1 ? "" : "s"} (⇧S cycles)`}
              onclick={() => project.apply(applyScenario(scenario.name))}
            >
              <span
                class={[
                  "grid size-3.5 shrink-0 place-items-center rounded-full border",
                  scenario.active ? "border-primary" : "border-body/50",
                ]}
              >
                {#if scenario.active}
                  <span class="size-1.5 rounded-full bg-primary"></span>
                {/if}
              </span>
              <span class="min-w-0 flex-1 truncate font-semibold"
                >{scenario.name}</span
              >
              <span class="font-mono text-[10px] opacity-70"
                >{scenario.lineIds.length}p</span
              >
              <span
                class={[
                  "font-mono text-[11px] tabular-nums",
                  scenarioTimes[i] === fastest ? "text-success" : "opacity-80",
                ]}>{scenarioTimes[i]?.toFixed(2)}s</span
              >
            </button>
          {/each}
        </div>
      </div>
    {/if}

    <div class="flex flex-col gap-1.5">
      <span class="mm-label">Forked paths</span>
      <ul class="flex flex-col gap-2">
        {#each forked as item (item.id)}
          {@const selected = editor.selectedLineId === item.id}
          <li
            class={[
              "flex flex-col gap-1.5 rounded-md border p-2 transition",
              selected ? "border-primary/70" : "border-border",
            ]}
          >
            <button
              type="button"
              class="flex items-center gap-2 text-left text-sm text-heading"
              title="Select this path"
              onclick={() => editor.selectFromList(item.id)}
            >
              <GitBranch class="size-3.5 shrink-0 text-label" />
              <span class="truncate font-semibold">{item.name}</span>
              <span class="ml-auto font-mono text-[10px] text-body"
                >{item.variants.length} variants</span
              >
            </button>
            <div class="flex flex-wrap gap-1">
              {#each item.variants as variant (variant.id)}
                {@const active = variant.id === item.fork.activeId}
                <button
                  type="button"
                  class={[
                    "max-w-full truncate rounded-sm border px-2 py-0.5 text-xs transition",
                    active
                      ? "mm-cta border-transparent"
                      : "border-border text-body hover:border-primary hover:text-heading",
                  ]}
                  aria-pressed={active}
                  onclick={() => {
                    project.apply(switchVariant(item.id, variant.id));
                    editor.selectFromList(item.id);
                  }}
                >
                  {variant.name}
                </button>
              {/each}
            </div>
          </li>
        {/each}
      </ul>
    </div>
  </div>
{/if}

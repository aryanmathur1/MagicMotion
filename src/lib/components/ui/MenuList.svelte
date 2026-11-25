<script lang="ts">
  import type { MenuEntry } from "./menu";
  import { surfaceClass } from "./styles";

  interface Props {
    entries: MenuEntry[];
    onPick: () => void;
    class?: string;
  }

  let { entries, onPick, class: className = "" }: Props = $props();
</script>

<div
  class={[
    surfaceClass,
    "min-w-52 p-1 text-sm shadow-[0_16px_40px_-16px_rgb(0_0_0/0.55)]",
    className,
  ]}
  role="menu"
>
  {#each entries as entry, index (index)}
    {#if entry === "separator"}
      <div class="my-1 h-px bg-border" role="separator"></div>
    {:else}
      <button
        type="button"
        role="menuitem"
        disabled={entry.disabled}
        class={[
          "flex w-full items-center justify-between gap-6 rounded-md px-2.5 py-1.5 text-left transition outline-none hover:bg-raised focus-visible:bg-raised disabled:pointer-events-none disabled:opacity-40",
          entry.danger ? "text-danger" : "text-heading",
        ]}
        onclick={() => {
          onPick();
          entry.run();
        }}
      >
        <span>{entry.label}</span>
        {#if entry.hint}
          <span class="font-mono text-xs text-body">{entry.hint}</span>
        {/if}
      </button>
    {/if}
  {/each}
</div>

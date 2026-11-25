<script lang="ts">
  import {
    Bot,
    GitBranch,
    Layers3,
    Route,
    Settings,
    Shapes,
  } from "@lucide/svelte";
  import type { Component } from "svelte";
  import type { DeckView } from "./deck";

  interface Props {
    view: DeckView;
    deckOpen: boolean;
    obstacles: boolean;
    forkCount: number;
    onSelect: (view: DeckView) => void;
    onSettings: () => void;
  }

  let { view, deckOpen, obstacles, forkCount, onSelect, onSettings }: Props =
    $props();

  let items = $derived([
    { id: "paths", label: "Paths", icon: Route, key: "1" },
    { id: "forks", label: "Forks", icon: GitBranch, key: "2" },
    { id: "robot", label: "Robot", icon: Bot, key: "3" },
    { id: "overlays", label: "Overlays", icon: Layers3, key: "4" },
    ...(obstacles
      ? [{ id: "obstacles", label: "Field", icon: Shapes, key: "5" }]
      : []),
  ] as { id: DeckView; label: string; icon: Component; key: string }[]);
</script>

<nav class="mm-rail" aria-label="Sections">
  <a
    href="https://metalmagicftc.org"
    target="_blank"
    rel="noreferrer"
    class="mm-rail-logo"
    title="Metal Magic FTC #23362"
  >
    <img src="/mm-logo.svg" alt="Metal Magic logo" draggable="false" />
  </a>

  <div class="flex flex-col gap-1">
    {#each items as item (item.id)}
      {@const Icon = item.icon}
      {@const active = deckOpen && view === item.id}
      <button
        type="button"
        class={["mm-rail-item", active && "mm-rail-item--active"]}
        aria-pressed={active}
        title={`${item.label} (${item.key}) · click again to hide the panel`}
        onclick={() => onSelect(item.id)}
      >
        <Icon class="size-5" />
        <span>{item.label}</span>
        {#if item.id === "forks" && forkCount > 0}
          <span class="mm-rail-badge">{forkCount}</span>
        {/if}
      </button>
    {/each}
  </div>

  <div class="mt-auto flex flex-col gap-1">
    <button
      type="button"
      class="mm-rail-item"
      title="Settings (⌘,)"
      onclick={onSettings}
    >
      <Settings class="size-5" />
      <span>Settings</span>
    </button>
    <a
      class="mm-rail-team"
      href="https://metalmagicftc.org"
      target="_blank"
      rel="noreferrer"
      title="metalmagicftc.org">#23362</a
    >
  </div>
</nav>

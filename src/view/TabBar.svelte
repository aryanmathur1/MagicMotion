<script lang="ts">
  import { GitBranch, GitFork, Plus, X } from "@lucide/svelte";
  import { tick } from "svelte";
  import type { Workspace } from "../state/workspace.svelte";

  interface Props {
    workspace: Workspace;
  }

  let { workspace }: Props = $props();

  let editingId: string | null = $state(null);
  let draft = $state("");
  let draggingId: string | null = $state(null);
  let dropIndex: number | null = $state(null);

  async function startRename(id: string, current: string) {
    editingId = id;
    draft = current;
    await tick();
    const input = document.getElementById(`tab-rename-${id}`);
    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
  }

  function finishRename(commit: boolean) {
    if (editingId && commit) workspace.rename(editingId, draft);
    editingId = null;
  }

  function onDragOver(event: DragEvent, index: number) {
    if (!draggingId) return;
    event.preventDefault();
    const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
    dropIndex =
      event.clientX < bounds.left + bounds.width / 2 ? index : index + 1;
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    if (draggingId !== null && dropIndex !== null) {
      const from = workspace.tabs.findIndex((tab) => tab.id === draggingId);
      workspace.move(draggingId, dropIndex > from ? dropIndex - 1 : dropIndex);
    }
    draggingId = null;
    dropIndex = null;
  }
</script>

<div
  class="mm-tabbar fixed inset-x-0 top-14 z-90 flex h-10 items-end gap-1 border-b border-border px-3"
  role="tablist"
  aria-label="Open autos"
>
  <div
    class="flex h-full min-w-0 flex-1 items-end gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none]"
    ondragover={(event) => event.preventDefault()}
    ondrop={onDrop}
    role="presentation"
  >
    {#each workspace.tabs as tab, index (tab.id)}
      {@const active = tab.id === workspace.activeId}
      {@const label = workspace.label(tab)}
      <div
        class={[
          "mm-tab group relative flex h-8 max-w-56 min-w-28 shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 pr-1 pl-3 text-xs transition",
          active
            ? "mm-tab--active border-border text-heading"
            : "border-transparent text-body hover:bg-primary/8 hover:text-heading",
          draggingId === tab.id && "opacity-40",
          dropIndex === index && "mm-drop-before",
          dropIndex === index + 1 &&
            index === workspace.tabs.length - 1 &&
            "mm-drop-after",
        ]}
        role="tab"
        tabindex="0"
        aria-selected={active}
        title={tab.forkedFrom
          ? `${label} — forked from ${tab.forkedFrom}`
          : label}
        draggable={editingId !== tab.id}
        onclick={() => workspace.switchTo(tab.id)}
        ondblclick={() => startRename(tab.id, label)}
        onauxclick={(event) => {
          if (event.button === 1) void workspace.close(tab.id);
        }}
        onkeydown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            workspace.switchTo(tab.id);
          } else if (event.key === "F2") {
            void startRename(tab.id, label);
          }
        }}
        ondragstart={(event) => {
          draggingId = tab.id;
          event.dataTransfer?.setData("text/plain", tab.id);
        }}
        ondragover={(event) => onDragOver(event, index)}
        ondragend={() => {
          draggingId = null;
          dropIndex = null;
        }}
      >
        {#if tab.forkedFrom}
          <GitBranch class="size-3 shrink-0 text-gold" />
        {/if}
        {#if editingId === tab.id}
          <input
            id={`tab-rename-${tab.id}`}
            class="w-full min-w-0 rounded bg-base px-1 py-0.5 text-xs text-heading outline-none ring-1 ring-primary"
            bind:value={draft}
            onclick={(event) => event.stopPropagation()}
            onkeydown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter") finishRename(true);
              if (event.key === "Escape") finishRename(false);
            }}
            onblur={() => finishRename(true)}
          />
        {:else}
          <span class="truncate">{label}</span>
        {/if}
        {#if workspace.isDirty(tab)}
          <span class="text-gold" title="Unsaved changes">•</span>
        {/if}
        <button
          type="button"
          class={[
            "ml-auto rounded p-0.5 text-body transition hover:bg-danger/15 hover:text-danger",
            active ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          ]}
          aria-label={`Close ${label}`}
          onclick={(event) => {
            event.stopPropagation();
            void workspace.close(tab.id);
          }}
        >
          <X class="size-3" />
        </button>
      </div>
    {/each}
  </div>

  <div class="flex shrink-0 items-center gap-1 pb-1">
    <button
      type="button"
      class="flex h-7 items-center gap-1 rounded-md px-2 text-xs text-body transition hover:bg-primary/10 hover:text-heading"
      title="New tab (⇧T)"
      onclick={() => workspace.newTab()}
    >
      <Plus class="size-3.5" /> New
    </button>
    <button
      type="button"
      class="mm-fork-button flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition"
      title="Fork this auto into a new scenario tab (⇧F)"
      onclick={() => workspace.forkTab()}
    >
      <GitFork class="size-3.5" /> Fork scenario
    </button>
  </div>
</div>

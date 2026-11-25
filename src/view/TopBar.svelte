<script lang="ts">
  import { Download, Redo2, Settings, Undo2 } from "@lucide/svelte";
  import { currentFilePath } from "../stores";
  import { basename } from "../utils/filename";
  import { useProject } from "../state/project.svelte";
  import IconButton from "../lib/components/ui/IconButton.svelte";
  import Menu from "../lib/components/ui/Menu.svelte";
  import type { MenuEntry } from "../lib/components/ui/menu";
  import { actionById, menuItem, type Action } from "./actions";

  interface Props {
    actions: Action[];
  }

  let { actions }: Props = $props();

  const project = useProject();
  const action = (id: string) => actionById(actions, id);
  const items = (...ids: (string | "separator")[]): MenuEntry[] =>
    ids.map((id) => (id === "separator" ? id : menuItem(action(id))));

  let fileEntries = $derived(
    items(
      "file.new",
      "file.open",
      "file.import",
      "separator",
      "file.save",
      "file.saveAs",
      "file.rename",
      "file.mirror",
      "separator",
      "app.palette",
    ),
  );
  let exportEntries = $derived(
    items(
      "export.java",
      "export.kotlin",
      "export.points",
      "export.json",
      "separator",
      "export.image",
      "export.gif",
    ),
  );
  let undo = $derived(menuItem(action("edit.undo")));
  let redo = $derived(menuItem(action("edit.redo")));
</script>

<header
  class="mm-header fixed inset-x-0 top-0 z-100 flex h-14 items-center justify-between gap-4 border-b border-border bg-surface/80 px-4 backdrop-blur"
>
  <div class="flex min-w-0 items-center gap-3">
    <div class="flex items-center gap-2 pr-2">
      <a
        href="https://metalmagicftc.org"
        target="_blank"
        rel="noreferrer"
        class="flex items-center gap-2.5"
        title="Metal Magic FTC #23362"
      >
        <img
          src="/mm-logo.svg"
          alt="Metal Magic logo"
          class="mm-logo size-8"
          draggable="false"
        />
        <span class="flex flex-col leading-none">
          <span class="mm-wordmark text-base whitespace-nowrap"
            >MagicMotion</span
          >
          <span
            class="mt-0.5 font-mono text-[9px] tracking-[0.18em] whitespace-nowrap text-body uppercase"
          >
            Metal Magic · FTC 23362
          </span>
        </span>
      </a>
    </div>
    <Menu label="File" entries={fileEntries} />
    <button
      type="button"
      class="truncate rounded-md px-2 py-1 text-sm text-body transition hover:bg-base hover:text-heading"
      title={$currentFilePath
        ? `${$currentFilePath} (click to rename)`
        : "Not saved yet (click to save with a name)"}
      onclick={$currentFilePath
        ? action("file.rename").run
        : action("file.save").run}
    >
      {basename($currentFilePath) || "Untitled"}
      {#if project.dirty}
        <span class="text-gold" title="Unsaved changes">•</span>
      {/if}
    </button>
  </div>

  <div class="flex items-center gap-1">
    <IconButton
      label={`Undo${undo.hint ? ` (${undo.hint})` : ""}`}
      disabled={undo.disabled}
      onclick={undo.run}
    >
      <Undo2 />
    </IconButton>
    <IconButton
      label={`Redo${redo.hint ? ` (${redo.hint})` : ""}`}
      disabled={redo.disabled}
      onclick={redo.run}
    >
      <Redo2 />
    </IconButton>
    <div class="mx-1.5 h-5 w-px bg-border"></div>
    <Menu label="Export" entries={exportEntries} align="end">
      {#snippet icon()}<Download />{/snippet}
    </Menu>
    <IconButton label="Settings" onclick={action("app.settings").run}>
      <Settings />
    </IconButton>
  </div>
</header>

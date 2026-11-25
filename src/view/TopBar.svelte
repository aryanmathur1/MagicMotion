<script lang="ts">
  import {
    Download,
    GitBranch,
    GitFork,
    Plus,
    Redo2,
    Settings,
    Undo2,
  } from "@lucide/svelte";
  import { useProject } from "../state/project.svelte";
  import type { Workspace } from "../state/workspace.svelte";
  import { applyScenario, scenariosOf } from "../model/forks";
  import IconButton from "../lib/components/ui/IconButton.svelte";
  import Menu from "../lib/components/ui/Menu.svelte";
  import type { MenuEntry } from "../lib/components/ui/menu";
  import { actionById, menuItem, type Action } from "./actions";
  import TabBar from "./TabBar.svelte";

  interface Props {
    actions: Action[];
    workspace: Workspace;
  }

  let { actions, workspace }: Props = $props();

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

  /** Quick scenario switching from anywhere, once the auto has forks. */
  let scenarios = $derived(scenariosOf(project.doc));
  let activeScenario = $derived(scenarios.find((s) => s.active));
  let scenarioEntries = $derived<MenuEntry[]>(
    scenarios.map((scenario) => ({
      label: `${scenario.active ? "● " : "○ "}${scenario.name}`,
      hint: `${scenario.lineIds.length} path${scenario.lineIds.length === 1 ? "" : "s"}`,
      run: () => project.apply(applyScenario(scenario.name)),
    })),
  );
</script>

<header
  class="fixed inset-x-0 top-0 z-100 flex h-14 items-stretch gap-3 border-b border-border bg-base pr-3 pl-4"
>
  <a
    href="https://metalmagicftc.org"
    target="_blank"
    rel="noreferrer"
    class="flex shrink-0 items-center gap-3 pr-2"
    title="Metal Magic FTC #23362"
  >
    <img
      src="/mm-logo.svg"
      alt="Metal Magic logo"
      class="mm-logo size-9"
      draggable="false"
    />
    <span class="flex flex-col gap-0.5">
      <strong class="mm-display text-[15px] whitespace-nowrap text-heading"
        >MagicMotion</strong
      >
      <small class="font-mono text-[11px] whitespace-nowrap text-label">
        Metal Magic · FTC #23362
      </small>
    </span>
  </a>

  <nav class="flex shrink-0 items-center gap-0.5" aria-label="Menus">
    <Menu label="File" entries={fileEntries} />
    <Menu label="Export" entries={exportEntries}>
      {#snippet icon()}<Download />{/snippet}
    </Menu>
  </nav>

  <div class="my-3 w-px shrink-0 bg-border"></div>

  <TabBar {workspace} />

  <div class="flex shrink-0 items-center gap-1.5">
    <button
      type="button"
      class="flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-semibold text-body transition hover:border-primary hover:text-heading"
      title="New tab (⇧T)"
      onclick={() => workspace.newTab()}
    >
      <Plus class="size-3.5" /> New
    </button>
    <button
      type="button"
      class="mm-cta flex h-8 items-center gap-1.5 rounded-md px-3 text-xs"
      title="Fork this auto into a new scenario tab (⇧F)"
      onclick={() => workspace.forkTab()}
    >
      <GitFork class="size-3.5" /> Fork tab
    </button>

    {#if scenarios.length > 1}
      <Menu
        label={activeScenario?.name ?? "Mixed"}
        entries={scenarioEntries}
        align="end"
      >
        {#snippet icon()}<GitBranch />{/snippet}
      </Menu>
    {/if}

    <div class="mx-1 h-5 w-px bg-border"></div>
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
    <IconButton label="Settings" onclick={action("app.settings").run}>
      <Settings />
    </IconButton>
  </div>
</header>

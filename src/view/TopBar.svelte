<script lang="ts">
  import {
    Download,
    GitBranch,
    GitFork,
    Plus,
    Redo2,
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
  class="mm-topbar relative z-100 flex h-14 items-stretch gap-3 border-b border-border pr-3 pl-5"
>
  <div class="flex shrink-0 flex-col justify-center gap-0.5 pr-1">
    <strong
      class="mm-display text-[15px] leading-none whitespace-nowrap text-heading"
      >MagicMotion</strong
    >
    <small
      class="font-mono text-[10px] leading-none whitespace-nowrap text-label"
      >Auto planner</small
    >
  </div>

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

    <a
      class="mm-text-link mx-2"
      href="https://metalmagicftc.org"
      target="_blank"
      rel="noreferrer"
      title="Metal Magic FTC #23362">metalmagicftc.org</a
    >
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
  </div>
</header>

<script lang="ts">
  import { onMount, untrack } from "svelte";
  import PanelDivider from "./lib/components/PanelDivider.svelte";
  import MobileBlocked from "./lib/components/MobileBlocked.svelte";
  import TopBar from "./view/TopBar.svelte";
  import NavRail from "./view/NavRail.svelte";
  import Deck from "./view/Deck.svelte";
  import type { DeckView } from "./view/deck";
  import FieldPanel from "./view/FieldPanel.svelte";
  import AppDialogs from "./view/AppDialogs.svelte";
  import {
    actionById,
    createActions,
    shortcutsFor,
    type ActionDeps,
  } from "./view/actions";
  import { installShortcuts } from "./lib/shortcuts";
  import { createDefaultProject, robotConfigOf } from "./io";
  import { DEFAULT_SETTINGS, FIELD_SIZE } from "./config";
  import { ProjectStore, provideProject } from "./state/project.svelte";
  import { EditorState, provideEditor } from "./state/editor.svelte";
  import { Playback, providePlayback } from "./state/playback.svelte";
  import { Prefs } from "./state/prefs.svelte";
  import { Overlays } from "./state/overlays.svelte";
  import { PanelLayout } from "./state/layout.svelte";
  import { ProjectFiles } from "./state/files.svelte";
  import { GifExport } from "./state/gifExport.svelte";
  import { Dialogs } from "./state/dialogs.svelte";
  import { Theme } from "./state/theme.svelte";
  import { Workspace } from "./state/workspace.svelte";

  const project = new ProjectStore(
    createDefaultProject(
      robotConfigOf(DEFAULT_SETTINGS),
      DEFAULT_SETTINGS.fieldMap,
    ),
  );
  const prefs = new Prefs(project);
  const overlays = new Overlays(project, () => prefs.settings);
  const playback = new Playback(project, overlays, () => prefs.settings);
  const editor = new EditorState(project);
  const layout = new PanelLayout(prefs);
  const files = new ProjectFiles(project, prefs, overlays);
  const gif = new GifExport(project, prefs, overlays);
  const dialogs = new Dialogs();
  const theme = new Theme();
  const workspace = new Workspace(project, editor, playback, files, prefs);
  provideProject(project);
  provideEditor(editor);
  providePlayback(playback);
  files.autosaveSession();
  workspace.autosave();

  // The deck replaces Pedro's two side panels: one panel on the right whose
  // content the nav rail picks. Auto-collapse still hides it while busy.
  let deckView = $state<DeckView>("paths");
  let busy = $derived(
    Boolean(prefs.settings.autoCollapsePanels) &&
      (playback.playing || editor.tool === "pen"),
  );
  let deckHidden = $derived(layout.rightHidden || busy);

  function selectDeck(view: DeckView) {
    if (deckView === view && !layout.rightHidden) {
      layout.toggle("right");
      return;
    }
    deckView = view;
    layout.show("right");
  }

  // Picking something new brings its editor up. Only a change of selection
  // does this, so the rail can still switch away while a path is selected.
  let lastPicked: string | null = null;
  $effect(() => {
    const picked = editor.selectedShape?.id ?? editor.primarySelectedId ?? null;
    if (picked === lastPicked) return;
    lastPicked = picked;
    if (!picked) return;
    untrack(() => {
      if (editor.selectedShape) deckView = "obstacles";
      else if (deckView !== "paths" && deckView !== "forks") deckView = "paths";
    });
  });

  onMount(() => {
    // The rail replaces the left panel, so it never takes width.
    layout.leftHidden = true;
    const keys: Record<string, DeckView> = {
      "1": "paths",
      "2": "forks",
      "3": "robot",
      "4": "overlays",
      "5": "obstacles",
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        target?.closest("input, textarea, select, [contenteditable]")
      ) {
        return;
      }
      const view = keys[event.key];
      if (!view) return;
      if (
        view === "obstacles" &&
        !prefs.settings.experimentalFeatures?.obstacles
      )
        return;
      selectDeck(view);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  let fieldElement = $state<HTMLDivElement>();
  let fieldPixels = $state(FIELD_SIZE);
  let appDialogs = $state<AppDialogs>();

  const deps: ActionDeps = {
    project,
    editor,
    playback,
    prefs,
    files,
    gif,
    layout,
    dialogs,
    theme,
    workspace,
    field: () => ({ element: fieldElement, pixels: fieldPixels }),
    exportCode: (format) => appDialogs?.exportCode(format),
  };
  const actions = createActions(deps);

  /** Only trust the browser's own report of a phone or tablet. */
  function isMobileDevice() {
    if (typeof navigator === "undefined") return false;
    const hint = (
      navigator as Navigator & { userAgentData?: { mobile?: boolean } }
    ).userAgentData?.mobile;
    return (
      hint === true ||
      /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk/i.test(navigator.userAgent)
    );
  }
  let isMobileBlocked = $state(isMobileDevice());

  onMount(async () => {
    await prefs.load();
    files.start();
    workspace.start();
    layout.restore(prefs.value);
  });

  onMount(() => {
    const updateMobile = () => (isMobileBlocked = isMobileDevice());
    window.addEventListener("resize", updateMobile);
    window.addEventListener("orientationchange", updateMobile);
    return () => {
      window.removeEventListener("resize", updateMobile);
      window.removeEventListener("orientationchange", updateMobile);
    };
  });

  onMount(() => installShortcuts(shortcutsFor(actions, deps)));
</script>

<svelte:window
  onmousemove={(event) => layout.moveResize(event)}
  onmouseup={() => layout.endResize()}
  onblur={() => layout.endResize()}
/>

{#if isMobileBlocked}
  <MobileBlocked />
{:else}
  <AppDialogs
    bind:this={appDialogs}
    {dialogs}
    {gif}
    {prefs}
    {theme}
    {files}
    {actions}
  />

  <div
    class="mm-shell"
    style={`--deck-width: ${deckHidden ? "0px" : `${Math.max(layout.rightWidth, 400)}px`};`}
  >
    <NavRail
      view={deckView}
      deckOpen={!deckHidden}
      obstacles={Boolean(prefs.settings.experimentalFeatures?.obstacles)}
      forkCount={Object.keys(project.doc.forks ?? {}).length}
      onSelect={selectDeck}
      onSettings={() => actionById(actions, "app.settings").run()}
    />
    <TopBar {actions} {workspace} />
    <FieldPanel
      settings={prefs.settings}
      {overlays}
      scheme={theme.resolved}
      bind:element={fieldElement}
      bind:pixels={fieldPixels}
    />
    <PanelDivider
      side="right"
      hidden={deckHidden}
      onResizeStart={(side, event) => layout.beginResize(side, event)}
      onRestore={() => layout.show("right")}
    />
    <Deck
      view={deckView}
      {prefs}
      {overlays}
      hidden={deckHidden}
      onHide={() => layout.toggle("right")}
    />
  </div>
{/if}

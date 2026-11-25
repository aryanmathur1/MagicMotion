<script lang="ts">
  import { Lock, LockOpen, Trash2, X } from "@lucide/svelte";
  import type { AtomicPath, BasePoint, Path, Settings } from "../../types";
  import PathVariants from "./PathVariants.svelte";
  import { FIELD_SIZE } from "../../config";
  import { gridSize, showGrid, snapToGrid } from "../../stores";
  import { updatePathById, updatePoint } from "../../model/commands";
  import { atomicSegments } from "../../utils/pathTraversal";
  import { useEditor } from "../../state/editor.svelte";
  import { useProject } from "../../state/project.svelte";
  import { PATH_COLORS } from "../../utils/color";
  import IconButton from "../../lib/components/ui/IconButton.svelte";
  import HeadingControls from "../../lib/components/HeadingControls.svelte";

  interface Props {
    line: AtomicPath;
    settings: Settings;
  }

  let { line, settings }: Props = $props();

  const project = useProject();
  const editor = useEditor();

  let number = $derived(
    atomicSegments(project.doc.lines).findIndex((path) => path.id === line.id) +
      1,
  );
  let index = $derived(editor.selectedPointIndex);
  let step = $derived($snapToGrid && $showGrid ? $gridSize : 0.1);
  let isOnlyPath = $derived(atomicSegments(project.doc.lines).length <= 1);
  /** A through-curve's inner points replace its control points. */
  let throughPoints = $derived(
    line.throughPoints?.length ? line.throughPoints : null,
  );

  /** Every point in driving order; `index` is its point address (0 is the end). */
  let rows = $derived([
    ...(throughPoints ?? line.controlPoints).map((point, i) => ({
      index: i + 1,
      label: `${throughPoints ? "T" : "CP"}${i + 1}`,
      point: point as BasePoint,
    })),
    { index: 0, label: "End", point: line.endPoint as BasePoint },
  ]);

  /** Typing into one field merges into one undo step. */
  function edit(field: string, update: (path: Path) => Path) {
    project.apply(updatePathById(line.id, update), {
      coalesce: `${line.id}.${field}`,
    });
  }

  function movePoint(pointIndex: number, patch: Partial<BasePoint>) {
    project.apply(
      updatePoint({ kind: "path", lineId: line.id, index: pointIndex }, patch),
      {
        coalesce: `${line.id}.${pointIndex}.${Object.keys(patch).join()}`,
      },
    );
  }

  function toggleLock(pointIndex: number, point: BasePoint) {
    project.apply(
      updatePoint(
        { kind: "path", lineId: line.id, index: pointIndex },
        { locked: !point.locked },
      ),
    );
  }

  const numberFrom = (input: HTMLInputElement) => {
    const value = parseFloat(input.value);
    return Number.isNaN(value) ? null : value;
  };
</script>

<div class="flex flex-col gap-4">
  <!-- Title: the name, edited in place. -->
  <div class="flex items-center gap-2">
    <span
      class="h-8 w-1 shrink-0 rounded-full"
      style={`background: ${line.color}`}
    ></span>
    <input
      class="mm-title-input"
      value={line.name || ""}
      placeholder={`Path ${number}`}
      aria-label="Path name"
      disabled={line.locked}
      oninput={(event) =>
        edit("name", (path) => ({
          ...path,
          name: event.currentTarget.value,
        }))}
    />
    <IconButton
      label={isOnlyPath ? "At least one path must remain" : "Delete path"}
      disabled={isOnlyPath || line.locked}
      class="hover:text-danger!"
      onclick={() => {
        editor.selectedPointIndex = 0;
        editor.deleteSelectedPoint();
      }}
    >
      <Trash2 />
    </IconButton>
  </div>

  <!-- Spec sheet: one label/value row per property. -->
  <dl class="mm-sheet">
    <div class="mm-sheet-row">
      <dt class="mm-sheet-key">Color</dt>
      <dd class="mm-sheet-value flex flex-wrap items-center gap-1">
        {#each PATH_COLORS as color (color)}
          <button
            type="button"
            class={[
              "mm-swatch",
              line.color.toLowerCase() === color.toLowerCase() &&
                "mm-swatch--active",
            ]}
            style={`background: ${color}`}
            aria-label={`Color ${color}`}
            disabled={line.locked}
            onclick={() => edit("color", (path) => ({ ...path, color }))}
          ></button>
        {/each}
        <label class="mm-swatch mm-swatch--custom" title="Pick a custom color">
          <input
            type="color"
            class="absolute inset-0 size-full cursor-pointer opacity-0"
            aria-label="Custom color"
            value={line.color}
            disabled={line.locked}
            oninput={(event) =>
              edit("color", (path) => ({
                ...path,
                color: event.currentTarget.value,
              }))}
          />
          +
        </label>
      </dd>
    </div>
    <div class="mm-sheet-row">
      <dt class="mm-sheet-key">Wait</dt>
      <dd class="mm-sheet-value flex items-center gap-2">
        <input
          class="mm-cell-input w-24"
          type="number"
          min="0"
          step="100"
          aria-label="Wait after the path (ms)"
          value={line.waitAfterMs ?? 0}
          disabled={line.locked}
          oninput={(event) =>
            edit("wait", (path) => ({
              ...path,
              waitAfterMs: Math.max(0, Number(event.currentTarget.value) || 0),
            }))}
        />
        <span class="font-mono text-[11px] text-body">ms</span>
      </dd>
    </div>
  </dl>

  <!-- Points as a coordinate table. -->
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center justify-between">
      <span class="mm-label">Waypoints</span>
      {#if !throughPoints}
        <button
          type="button"
          class="mm-text-link"
          disabled={line.locked}
          title="Add control point (A)"
          onclick={() => editor.addControlPoint()}>Control point</button
        >
      {/if}
    </div>
    <div class="mm-table" role="table" aria-label="Path points">
      <div class="mm-table-row mm-table-head" role="row">
        <span role="columnheader">Pt</span>
        <span role="columnheader">X in</span>
        <span role="columnheader">Y in</span>
        <span role="columnheader"></span>
      </div>
      {#each rows as row (row.index)}
        {@const locked = Boolean(line.locked || row.point.locked)}
        {@const selected = index === row.index}
        <div
          class={["mm-table-row", selected && "mm-table-row--selected"]}
          role="row"
        >
          <span class="mm-table-key" role="cell">{row.label}</span>
          {#each ["x", "y"] as const as axis (axis)}
            <input
              class="mm-cell-input [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              type="number"
              min="0"
              max={FIELD_SIZE}
              {step}
              aria-label={`${row.label} ${axis.toUpperCase()}`}
              value={Number(row.point[axis].toFixed(2))}
              disabled={locked}
              onfocus={() => (editor.selectedPointIndex = row.index)}
              oninput={(event) => {
                const value = numberFrom(event.currentTarget);
                if (value !== null) movePoint(row.index, { [axis]: value });
              }}
            />
          {/each}
          <span class="flex items-center justify-end" role="cell">
            <IconButton
              label={row.point.locked ? "Unlock point" : "Lock point"}
              size="sm"
              active={Boolean(row.point.locked)}
              disabled={line.locked}
              onclick={() => toggleLock(row.index, row.point)}
            >
              {#if row.point.locked}<Lock />{:else}<LockOpen />{/if}
            </IconButton>
            {#if row.index > 0}
              <IconButton
                label={throughPoints
                  ? "Delete through point"
                  : "Delete control point"}
                size="sm"
                class="hover:text-danger!"
                disabled={locked}
                onclick={() => {
                  editor.selectedPointIndex = row.index;
                  editor.deleteSelectedPoint();
                }}
              >
                <X />
              </IconButton>
            {:else}
              <span class="size-7"></span>
            {/if}
          </span>
        </div>
      {/each}
    </div>
  </div>

  <div class="flex flex-col gap-2">
    <span class="mm-label">Heading</span>
    <HeadingControls
      heading={line.heading}
      locked={line.locked}
      onChange={(heading) => edit("heading", (path) => ({ ...path, heading }))}
    />
  </div>

  <PathVariants {line} {settings} />
</div>

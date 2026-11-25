<script lang="ts">
  import { Pause, Play, Repeat } from "@lucide/svelte";
  import type { Obstacle } from "../model/collision";
  import { formatTime } from "../utils";
  import { useProject } from "../state/project.svelte";
  import { usePlayback } from "../state/playback.svelte";
  import IconButton from "../lib/components/ui/IconButton.svelte";
  import { atomicSegments } from "../utils/pathTraversal";

  const project = useProject();
  const playback = usePlayback();

  let percentOf = (seconds: number) =>
    playback.duration > 0 ? (seconds / playback.duration) * 100 : 0;

  /** The auto as a strip of blocks, one per path or wait, sized by time. */
  let blocks = $derived.by(() => {
    const segments = atomicSegments(project.doc.lines);
    return playback.prediction.timeline.map((event, index) => {
      const at = segments.findIndex((line) => line.id === event.lineId);
      const line = segments[at];
      return {
        key: `${index}`,
        travel: event.type === "travel",
        start: percentOf(event.startTime),
        width: percentOf(event.duration),
        color: line?.color ?? "#888888",
        label:
          event.type === "travel"
            ? line?.name || `Path ${at + 1}`
            : event.name || "Wait",
        seconds: event.duration,
        forked: Boolean(line && project.doc.forks?.[line.id]),
      };
    });
  });
  function collisionLabel(obstacle: Obstacle) {
    if (obstacle.kind === "wall") return "Hits the field wall";
    const shape = project.doc.shapes.find(
      (candidate) => candidate.id === obstacle.shapeId,
    );
    return `Hits ${shape?.name || "an obstacle"}`;
  }
  let bands = $derived(
    playback.collisions.map((collision) => ({
      start: percentOf(collision.start),
      end: percentOf(collision.end),
      label: collisionLabel(collision.obstacle),
    })),
  );
</script>

<div class="flex items-center gap-4">
  <div class="flex items-center gap-1.5">
    <button
      type="button"
      class="mm-play"
      aria-label={playback.playing ? "Pause (Space)" : "Play (Space)"}
      title={playback.playing ? "Pause (Space)" : "Play (Space)"}
      onclick={() => playback.toggle()}
    >
      {#if playback.playing}<Pause class="size-4" />{:else}<Play
          class="ml-0.5 size-4"
        />{/if}
    </button>
    <IconButton
      label={playback.loop ? "Looping" : "Loop"}
      active={playback.loop}
      size="sm"
      onclick={() => (playback.loop = !playback.loop)}
    >
      <Repeat />
    </IconButton>
  </div>

  <div class="relative min-w-0 flex-1">
    <div class="mm-timeline-track">
      {#each blocks as block (block.key)}
        <button
          type="button"
          class={["mm-timeline-block", !block.travel && "mm-timeline-wait"]}
          style={block.travel
            ? `flex: ${Math.max(block.width, 0.01)} 1 0; background: color-mix(in srgb, ${block.color} 30%, transparent); box-shadow: inset 0 -3px 0 ${block.color};`
            : `flex: ${Math.max(block.width, 0.01)} 1 0;`}
          title={`${block.label} · ${block.seconds.toFixed(2)}s`}
          onclick={() => playback.seek(block.start)}
        >
          <span class="truncate">{block.forked ? "⑂ " : ""}{block.label}</span>
        </button>
      {/each}
    </div>
    {#each bands as band, index (index)}
      <button
        type="button"
        class="absolute -bottom-1.5 z-20 h-1 rounded-full bg-danger"
        title={band.label}
        aria-label={band.label}
        style={`left: ${band.start}%; width: ${Math.max(0.6, band.end - band.start)}%;`}
        onclick={() => playback.seek(band.start)}
      ></button>
    {/each}
    <div class="mm-playhead z-30" style={`left: ${playback.percent}%`}></div>
    <input
      type="range"
      min="0"
      max="100"
      step="0.000001"
      value={playback.percent}
      aria-label="Playback position"
      class="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
      oninput={(event) => playback.seek(parseFloat(event.currentTarget.value))}
    />
  </div>

  <div class="flex flex-col items-end leading-tight">
    <span class="font-mono text-lg font-medium text-heading tabular-nums"
      >{formatTime(playback.seconds)}</span
    >
    <span class="font-mono text-[10px] text-body tabular-nums"
      >of {formatTime(playback.duration)} · {playback.prediction.totalDistance.toFixed(
        0,
      )} in</span
    >
  </div>
</div>

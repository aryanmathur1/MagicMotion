<script lang="ts">
  import { Crosshair, MousePointer2, PenTool, Plus } from "@lucide/svelte";
  import IconButton from "../lib/components/ui/IconButton.svelte";
  import { useEditor } from "../state/editor.svelte";

  const editor = useEditor();
</script>

<div
  class="mm-toolstrip"
  role="toolbar"
  aria-label="Tools"
  aria-orientation="horizontal"
>
  <IconButton
    label="Select (Esc)"
    active={editor.tool === "select"}
    onclick={() => editor.setTool("select")}
  >
    <MousePointer2 />
  </IconButton>
  <IconButton
    label="Pen: draw a path (P)"
    active={editor.tool === "pen"}
    onclick={() => editor.setTool("pen")}
  >
    <PenTool />
  </IconButton>
  <IconButton
    label="Pick a coordinate (C)"
    active={editor.tool === "coordinate"}
    onclick={() => editor.setTool("coordinate")}
  >
    <Crosshair />
  </IconButton>
  <div class="mx-0.5 h-5 w-px bg-border"></div>
  <IconButton label="Add path (W)" onclick={() => editor.addPath()}>
    <Plus />
  </IconButton>
</div>

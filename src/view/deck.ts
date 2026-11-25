/** What the right-hand deck shows; chosen from the nav rail. */
export type DeckView = "paths" | "forks" | "robot" | "overlays" | "obstacles";

export const DECK_TITLES: Record<DeckView, { eyebrow: string; title: string }> =
  {
    paths: { eyebrow: "01 / Build", title: "Paths" },
    forks: { eyebrow: "02 / Scenarios", title: "Forks" },
    robot: { eyebrow: "03 / Setup", title: "Robot" },
    overlays: { eyebrow: "04 / Compare", title: "Overlays" },
    obstacles: { eyebrow: "05 / Field", title: "Obstacles" },
  };

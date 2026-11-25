import { describe, expect, it } from "vitest";
import {
  CLASSIC_ROBOT_IMAGE,
  DEFAULT_ROBOT_IMAGE,
  DEFAULT_SETTINGS,
} from "../src/config/defaults";
import { normalizeLegacyFieldMap } from "../src/utils/settingsPersistence";

describe("default robot image", () => {
  it("is MagicBot", () => {
    expect(DEFAULT_SETTINGS.robotImage).toBe("/MagicBot.svg");
  });

  it("moves settings saved with the old default to MagicBot", () => {
    const settings = normalizeLegacyFieldMap({
      ...DEFAULT_SETTINGS,
      robotImage: "/robot.png",
    });
    expect(settings.robotImage).toBe(DEFAULT_ROBOT_IMAGE);
  });

  it("keeps a robot the user picked", () => {
    for (const robotImage of [CLASSIC_ROBOT_IMAGE, "/JefferyThePotato.png"]) {
      expect(
        normalizeLegacyFieldMap({ ...DEFAULT_SETTINGS, robotImage }).robotImage,
      ).toBe(robotImage);
    }
  });
});

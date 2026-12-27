import { describe, expect, it } from "bun:test";
import { modules, resolveConversion, resolveConversions } from "../index";

describe("resolver", () => {
  it("picks color for rgb input", () => {
    const result = resolveConversion("rgb(10, 20, 30)", modules);
    expect(result?.module.id).toBe("color");
  });

  it('detects "100f" as both temperature and color (prefers temperature)', () => {
    const temperature = modules.find((module) => module.id === "temperature");
    const color = modules.find((module) => module.id === "color");
    expect(temperature).toBeTruthy();
    expect(color).toBeTruthy();

    const tempDetection = temperature?.detect("100f");
    const tempNormalized = tempDetection?.normalizedInput as
      | { kelvin: number }
      | undefined;
    expect(tempNormalized?.kelvin).toBeCloseTo(310.9278, 4);

    const colorDetection = color?.detect("100f");
    const colorNormalized = colorDetection?.normalizedInput as
      | { hex: string }
      | undefined;
    expect(colorNormalized?.hex).toBe("#110000FF");

    const results = resolveConversions("100f", modules);
    expect(results.map((r) => r.module.id)).toEqual(["temperature", "color"]);

    const result = resolveConversion("100f", modules);
    expect(result?.module.id).toBe("temperature");
  });

  it("biases toward configured module when scores tie", () => {
    const result = resolveConversion("70 kg", modules, {
      biasModuleId: "mass",
    });
    expect(result?.module.id).toBe("mass");
  });

  it("detects speed notation", () => {
    const result = resolveConversion("36 km/h", modules);
    expect(result?.module.id).toBe("speed");
  });

  it("detects mph speed notation", () => {
    const result = resolveConversion("60 mph", modules);
    expect(result?.module.id).toBe("speed");
  });

  it("detects force notation", () => {
    const result = resolveConversion("10 N", modules);
    expect(result?.module.id).toBe("force");
  });

  it("detects moment (torque) notation", () => {
    const result = resolveConversion("10 N·m", modules);
    expect(result?.module.id).toBe("moment");
  });

  it("detects Beaufort windspeed notation", () => {
    const result = resolveConversion("1Bft", modules);
    expect(result?.module.id).toBe("windspeed");
  });

  it("detects pressure notation", () => {
    const result = resolveConversion("1013.25 hPa", modules);
    expect(result?.module.id).toBe("pressure");
  });

  it("detects radar reflectivity dBZ notation", () => {
    const result = resolveConversion("40 dBZ", modules);
    expect(result?.module.id).toBe("rain-rate");
  });

  it("detects data-size notation", () => {
    const result = resolveConversion("1024mb", modules);
    expect(result?.module.id).toBe("data-size");
  });

  it("detects volume notation", () => {
    const result = resolveConversion("2 L", modules);
    expect(result?.module.id).toBe("volume");
  });

  it("detects temperature notation", () => {
    const result = resolveConversion("100 C", modules);
    expect(result?.module.id).toBe("temperature");
  });

  it("distinguishes zoned clocks from plain clocks, durations and pints", () => {
    expect(resolveConversion("9am pt")?.module.id).toBe("time-zone");
    expect(resolveConversion("9am")?.module.id).toBe("time");
    expect(resolveConversion("90m")?.module.id).toBe("time");
    expect(resolveConversion("9 pt")?.module.id).toBe("volume");
    expect(resolveConversion("1000 pt")?.module.id).toBe("volume");
    expect(resolveConversion("1500 PT")?.module.id).toBe("volume");
    expect(resolveConversion("0900 pt")?.module.id).toBe("time-zone");
    expect(resolveConversion("2.50 pt")?.module.id).toBe("volume");
    expect(resolveConversion("2.50 PM pt")?.module.id).toBe("time-zone");
  });

  it("returns null for empty input", () => {
    expect(resolveConversion("   ", modules)).toBeNull();
  });
});

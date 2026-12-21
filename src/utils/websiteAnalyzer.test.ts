import { describe, expect, it, vi } from "vitest";

const close = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("./browser", () => ({
  launchBrowser: vi.fn().mockResolvedValue({ close }),
  createGuardedContext: vi.fn(),
}));

import { WebsiteAnalyzer } from "./websiteAnalyzer";

describe("WebsiteAnalyzer cleanup", () => {
  it("closes the browser when context creation fails during initialize", async () => {
    const analyzer = new WebsiteAnalyzer({
      createContext: () => Promise.reject(new Error("context failed")),
    });

    await expect(
      analyzer.analyzeWebsite("https://example.com"),
    ).rejects.toThrow("context failed");
    expect(close).toHaveBeenCalledTimes(1);
  });
});

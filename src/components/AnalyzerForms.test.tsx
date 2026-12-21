import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import WebsiteAnalyzer from "@/components/WebsiteAnalyzer";
import ImageAnalyzer from "@/components/ImageAnalyzer";
import FormAccessibilityAnalyzer from "@/components/FormAccessibilityAnalyzer";
import DynamicContentAnalyzer from "@/components/DynamicContentAnalyzer";
import KeyboardNavigationChecker from "@/components/KeyboardNavigationChecker";

const cases = [
  ["website", WebsiteAnalyzer, /Website URL to analyze/],
  ["image", ImageAnalyzer, /Page URL for image analysis/],
  ["form", FormAccessibilityAnalyzer, /Page URL for form analysis/],
  ["dynamic", DynamicContentAnalyzer, /Page URL for dynamic content analysis/],
  ["keyboard", KeyboardNavigationChecker, /Page URL for keyboard navigation/],
] as const;

// Typing a URL and submitting the surrounding form is what Enter does.
function submitUrl(label: RegExp) {
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value: "https://example.com" } });
  fireEvent.submit(input.closest("form") as HTMLFormElement);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe.each(cases)("%s analyzer", (_name, Component, label) => {
  it("submits with Enter in the labelled URL field", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "boom" }), { status: 500 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    render(<Component />);
    submitUrl(label);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it("shows a generic message when the server returns a non-JSON error page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>Bad gateway</html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );
    render(<Component />);
    submitUrl(label);
    const alert = await screen.findByText("Analysis failed (HTTP 502)");
    expect(alert).toBeTruthy();
  });

  it("shows the server's JSON error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Rate limit hit" }), {
          status: 429,
        }),
      ),
    );
    render(<Component />);
    submitUrl(label);
    expect(await screen.findByText(/Rate limit hit/)).toBeTruthy();
  });
});

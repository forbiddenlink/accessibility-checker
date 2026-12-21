import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { launchBrowser, createGuardedContext } from "@/utils/browser";
import { ImageAnalyzer } from "@/utils/imageAnalyzer";
import { validateUrl } from "@/utils/security";
import { readUrlBody } from "@/utils/requestBody";

export const runtime = "nodejs";

// Chromium cold start (binary unpack + launch) exceeds the default limit.
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await readUrlBody(request);
    if (!body.ok) return body.response;
    const { url } = body;

    if (!url) {
      return NextResponse.json({ error: "URL is required" }, { status: 400 });
    }

    const securityCheck = await validateUrl(url);
    if (!securityCheck.valid) {
      return NextResponse.json(
        { error: securityCheck.error || "Invalid Request" },
        { status: 400 },
      );
    }

    const browser = await launchBrowser();

    try {
      const context = await createGuardedContext(browser);
      const page = await context.newPage();
      try {
        await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
      } catch (error) {
        // The target site failing to load is an upstream failure, not an app
        // bug: answer 502 and keep it out of Sentry.
        console.error(
          "Image analysis target failed to load:",
          error instanceof Error ? error.message : "Unknown error",
        );
        return NextResponse.json(
          { error: "Could not load the requested page" },
          { status: 502 },
        );
      }

      const analyzer = new ImageAnalyzer(page);
      const results = await analyzer.analyzeImages();

      return NextResponse.json({ results });
    } finally {
      await browser.close();
    }
  } catch (error) {
    Sentry.captureException(error);
    console.error(
      "Error analyzing images:",
      error instanceof Error ? error.message : "Unknown error",
    );
    return NextResponse.json(
      { error: "Failed to analyze images" },
      { status: 500 },
    );
  }
}

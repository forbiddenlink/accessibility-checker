"use client";

import { useMemo, useState } from "react";
import { getContrastRatio, getLuminance, hexToRgb } from "@/utils/colorUtils";

function CheckIcon({ pass }: { pass: boolean }) {
  return (
    <>
      <span
        className={`w-5 h-5 mr-2 rounded-full flex items-center justify-center ${
          pass ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
        }`}
        aria-hidden="true"
      >
        {pass ? "✓" : "✕"}
      </span>
      {/* The icon is hidden from assistive tech; this carries the result. */}
      <span className="sr-only">{pass ? "Pass:" : "Fail:"}</span>
    </>
  );
}

export default function ScreenshotDemo() {
  const [foregroundColor, setForegroundColor] = useState("#1A365D");
  const [backgroundColor, setBackgroundColor] = useState("#EDF2F7");

  const ratio = useMemo(() => {
    const fg = hexToRgb(foregroundColor);
    const bg = hexToRgb(backgroundColor);
    if (!fg || !bg) return null;
    return getContrastRatio(
      getLuminance(fg.r, fg.g, fg.b),
      getLuminance(bg.r, bg.g, bg.b),
    );
  }, [foregroundColor, backgroundColor]);

  const checks = {
    aaNormal: ratio !== null && ratio >= 4.5,
    aaLarge: ratio !== null && ratio >= 3,
    aaaNormal: ratio !== null && ratio >= 7,
    aaaLarge: ratio !== null && ratio >= 4.5,
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="glass-morphism p-8 rounded-xl">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-2xl font-semibold text-foreground">
            Check Color Contrast
          </h1>
          <div className="flex items-center space-x-2">
            <div
              className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-400/20 text-blue-200 text-xs"
              aria-hidden="true"
            >
              ?
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <label
              htmlFor="text-color"
              className="block text-sm font-medium text-foreground mb-2"
            >
              Text Color
            </label>
            <div className="flex items-center space-x-4">
              <div
                className="w-12 h-12 rounded-lg shadow-inner border border-white/20"
                style={{ backgroundColor: foregroundColor }}
                aria-hidden="true"
              />
              <input
                id="text-color"
                type="text"
                value={foregroundColor}
                onChange={(e) => setForegroundColor(e.target.value)}
                className="block w-full rounded-lg bg-black/50 border-white/10 text-white shadow-sm focus:border-accent focus:ring-accent"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="background-color"
              className="block text-sm font-medium text-foreground mb-2"
            >
              Background Color
            </label>
            <div className="flex items-center space-x-4">
              <div
                className="w-12 h-12 rounded-lg shadow-inner border border-white/20"
                style={{ backgroundColor: backgroundColor }}
                aria-hidden="true"
              />
              <input
                id="background-color"
                type="text"
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="block w-full rounded-lg bg-black/50 border-white/10 text-white shadow-sm focus:border-accent focus:ring-accent"
              />
            </div>
          </div>
        </div>

        <div className="mt-8">
          <button
            type="button"
            disabled
            className="btn-accent w-full py-3 px-6 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Check Contrast
          </button>
        </div>
      </div>

      <div className="glass-morphism p-8 rounded-xl">
        <div className="flex items-center justify-between mb-8">
          <h2 className="text-2xl font-semibold text-foreground">Results</h2>
          <span className="text-sm text-muted-foreground">
            Contrast ratio:{" "}
            {ratio !== null ? `${ratio.toFixed(2)}:1` : "invalid color"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
          <div className="bg-white/5 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center">
              <span className="bg-blue-400/20 text-blue-200 px-3 py-1 rounded-full text-sm mr-3">
                AA
              </span>
              WCAG 2.1 Level AA
            </h3>
            <div className="space-y-2">
              <div className="flex items-center">
                <CheckIcon pass={checks.aaNormal} />
                <span>Normal text (4.5:1)</span>
              </div>
              <div className="flex items-center">
                <CheckIcon pass={checks.aaLarge} />
                <span>Large text (3:1)</span>
              </div>
            </div>
          </div>

          <div className="bg-white/5 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center">
              <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-sm mr-3">
                AAA
              </span>
              WCAG 2.1 Level AAA
            </h3>
            <div className="space-y-2">
              <div className="flex items-center">
                <CheckIcon pass={checks.aaaNormal} />
                <span>Normal text (7:1)</span>
              </div>
              <div className="flex items-center">
                <CheckIcon pass={checks.aaaLarge} />
                <span>Large text (4.5:1)</span>
              </div>
            </div>
          </div>
        </div>

        <div
          className="p-8 rounded-xl transition-all duration-300 shadow-lg mb-8"
          style={{
            backgroundColor: backgroundColor,
            color: foregroundColor,
          }}
        >
          <p className="text-3xl font-bold mb-4">Sample Text</p>
          <p className="text-lg mb-4">
            This is how your text will look with the selected colors.
          </p>
          <p className="text-base">
            The quick brown fox jumps over the lazy dog.
          </p>
        </div>

        <div className="flex justify-end space-x-4">
          <button
            type="button"
            disabled
            className="px-4 py-2 text-blue-400 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Save Palette
          </button>
          <button
            type="button"
            disabled
            className="px-4 py-2 bg-white text-black rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Export Results
          </button>
        </div>
      </div>
    </div>
  );
}

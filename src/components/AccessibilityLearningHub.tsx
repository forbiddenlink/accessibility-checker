"use client";

import { useState } from "react";

interface LearningResource {
  id: string;
  title: string;
  category: "tutorial" | "casestudy" | "bestpractice";
  content: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  tags: string[];
}

const INITIAL_RESOURCES: LearningResource[] = [
  {
    id: "color-contrast",
    title: "Understanding Color Contrast",
    category: "tutorial",
    difficulty: "beginner",
    content: `Color contrast is essential for making content readable by users with visual impairments.
    WCAG 2.2 requires a contrast ratio of at least 4.5:1 for normal text and 3:1 for large text.
    
    Key points:
    • Test all color combinations in your design
    • Consider both normal and large text requirements
    • Don't forget about hover and focus states
    • Test in different lighting conditions`,
    tags: ["color", "contrast", "WCAG", "visual"],
  },
  {
    id: "semantic-html",
    title: "Semantic HTML Best Practices",
    category: "bestpractice",
    difficulty: "beginner",
    content: `Using semantic HTML elements helps screen readers and other assistive technologies 
    understand your content structure.
    
    Best practices:
    • Use proper heading hierarchy (h1-h6)
    • Choose semantic elements over divs when possible
    • Include ARIA labels when needed
    • Ensure form elements have proper labels`,
    tags: ["HTML", "semantic", "structure", "screen-readers"],
  },
  {
    id: "keyboard-nav",
    title: "Keyboard Navigation Essentials",
    category: "tutorial",
    difficulty: "intermediate",
    content: `Many users rely on keyboard navigation. Ensuring your site works without a mouse is crucial.
    
    Key requirements:
    • All interactive elements must be focusable
    • Focus order should be logical
    • Provide visible focus indicators
    • Implement skip links for main content`,
    tags: ["keyboard", "navigation", "focus", "interaction"],
  },
];

// Resource bodies are plain text with "•" bullet lines; render real lists.
function ResourceBody({ content }: { content: string }) {
  const blocks: { type: "p" | "ul"; lines: string[] }[] = [];
  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.startsWith("•");
    const text = bullet ? line.replace(/^•\s*/, "") : line;
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.type === "ul") last.lines.push(text);
      else blocks.push({ type: "ul", lines: [text] });
    } else if (last?.type === "p") {
      last.lines.push(text);
    } else {
      blocks.push({ type: "p", lines: [text] });
    }
  }
  return (
    <div className="text-muted-foreground mb-6 text-sm leading-relaxed space-y-3 md:col-start-2">
      {blocks.map((b, i) =>
        b.type === "ul" ? (
          <ul key={i} className="list-disc pl-5 space-y-1">
            {b.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b.lines.join(" ")}</p>
        ),
      )}
    </div>
  );
}

export default function AccessibilityLearningHub() {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredResources = INITIAL_RESOURCES.filter((resource) => {
    const matchesCategory =
      selectedCategory === "all" || resource.category === selectedCategory;
    const matchesDifficulty =
      selectedDifficulty === "all" ||
      resource.difficulty === selectedDifficulty;
    const matchesSearch =
      resource.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      resource.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      resource.tags.some((tag) =>
        tag.toLowerCase().includes(searchQuery.toLowerCase()),
      );

    return matchesCategory && matchesDifficulty && matchesSearch;
  });

  return (
    <div className="glass-morphism p-8 rounded-xl">
      <div className="flex justify-between items-center mb-8">
        <h2 className="text-2xl font-semibold text-white">
          Accessibility Learning Hub
        </h2>
      </div>

      {/* Search and Filters */}
      <div className="mb-8 space-y-4">
        <div className="relative group">
          <input
            type="text"
            aria-label="Search accessibility resources"
            placeholder="Search resources..."
            className="relative w-full p-3 bg-black/50 border border-white/10 rounded-lg text-white placeholder-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent transition-all"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-4">
          <div className="relative">
            <select
              aria-label="Filter resources by category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="p-3 bg-card border border-white/10 rounded-lg text-white focus:outline-none focus:ring-1 focus:ring-accent appearance-none pr-10 cursor-pointer"
            >
              <option value="all">All Categories</option>
              <option value="tutorial">Tutorials</option>
              <option value="casestudy">Case Studies</option>
              <option value="bestpractice">Best Practices</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-white/50">
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M19 9l-7 7-7-7"
                ></path>
              </svg>
            </div>
          </div>

          <div className="relative">
            <select
              aria-label="Filter resources by difficulty level"
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              className="p-3 bg-card border border-white/10 rounded-lg text-white focus:outline-none focus:ring-1 focus:ring-accent appearance-none pr-10 cursor-pointer"
            >
              <option value="all">All Levels</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-white/50">
              <svg
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M19 9l-7 7-7-7"
                ></path>
              </svg>
            </div>
          </div>
        </div>
      </div>

      <p role="status" className="sr-only">
        {`${filteredResources.length} resource${filteredResources.length === 1 ? "" : "s"} shown.`}
      </p>
      {filteredResources.length === 0 && (
        <p className="py-8 text-muted-foreground">
          No resources match these filters yet. Try another category or level.
        </p>
      )}

      {/* Resources Grid */}
      <div className="border-t border-[rgb(var(--rule))] divide-y divide-[rgb(var(--rule)/0.28)]">
        {filteredResources.map((resource) => (
          <article
            key={resource.id}
            className="py-8 md:grid md:grid-cols-[minmax(0,20rem)_1fr] md:gap-x-12"
          >
            <div className="flex items-start justify-between gap-4 mb-4 md:row-span-2 md:flex-col md:justify-start">
              <h3 className="text-xl font-semibold text-white ">
                {resource.title}
              </h3>
              <span
                className={`
                px-2 py-0.5 text-xs font-medium border
                ${
                  resource.difficulty === "beginner"
                    ? "badge-pass"
                    : resource.difficulty === "intermediate"
                      ? "badge-warn"
                      : "badge-fail"
                }
              `}
              >
                {resource.difficulty}
              </span>
            </div>

            <ResourceBody content={resource.content} />

            <div className="flex flex-wrap gap-2 mt-auto md:col-start-2">
              {resource.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-1 bg-white/5 border border-white/5 rounded text-xs text-muted-foreground font-mono"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

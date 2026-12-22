import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TestRunner } from "@/components/test-runner";

const project = { createdAt: "2026-08-14T12:00:00.000Z", hasSourceFrames: true, processor: "laptop" };

describe("TestRunner saved captures", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("explains why an older 24-photo capture cannot be re-run instead of letting it fail", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url === "/api/projects"
      ? { projects: [
          { ...project, id: "old", name: "Old room", photoCount: 24 },
          { ...project, id: "quick", name: "Quick room", photoCount: 12 },
          { ...project, id: "full", name: "Full room", photoCount: 36 },
        ] }
      : { testCases: [], invalid: [] })));

    render(<TestRunner />);

    expect(await screen.findByRole("button", { name: "Run Old room" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save Old room as a test case" })).toBeDisabled();
    expect(screen.getAllByText(/Older capture format/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Run Quick room" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Run Full room" })).toBeEnabled();
  });
});

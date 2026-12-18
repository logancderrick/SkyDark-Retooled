import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFutureFlags } from "../../lib/routerFutureFlags";
import { AppProvider } from "../../contexts/AppContext";
import { SkydarkDataContext } from "../../contexts/SkydarkDataContext";
import { buildDemoSkydarkState } from "../../dev/demoSkydarkData";
import type { SkydarkDataState } from "../../hooks/useSkydarkData";
import MainLayout from "./MainLayout";

const refetch = vi.fn(async () => {});

function MainLayoutHarness({ error, warning }: { error?: string | null; warning?: string | null }) {
  const data: SkydarkDataState = {
    ...buildDemoSkydarkState(),
    error: error ?? null,
    warning: warning ?? null,
  };
  const value = {
    data,
    refetch,
    refetchEvents: vi.fn(async () => {}),
    refetchLists: vi.fn(async () => {}),
  };
  return (
    <MemoryRouter future={routerFutureFlags} initialEntries={["/calendar"]}>
      <SkydarkDataContext.Provider value={value}>
        <AppProvider>
          <MainLayout>
            <div>content</div>
          </MainLayout>
        </AppProvider>
      </SkydarkDataContext.Provider>
    </MemoryRouter>
  );
}

describe("MainLayout error banner", () => {
  it("re-shows the banner when a different error arrives after dismiss", () => {
    const { rerender } = render(<MainLayoutHarness error="err-a" />);
    expect(screen.getByRole("alert").textContent).toContain("err-a");

    fireEvent.click(screen.getByRole("button", { name: "Dismiss error" }));
    expect(screen.queryByRole("alert")).toBeNull();

    rerender(<MainLayoutHarness error="err-b" />);
    expect(screen.getByRole("alert").textContent).toContain("err-b");
  });

  it("shows a dismissible status notice for a partial warning, not a red alert", () => {
    render(<MainLayoutHarness warning="1 data request failed to load." />);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("1 data request failed to load.");

    fireEvent.click(screen.getByRole("button", { name: "Dismiss notice" }));
    expect(screen.queryByRole("status")).toBeNull();
  });
});

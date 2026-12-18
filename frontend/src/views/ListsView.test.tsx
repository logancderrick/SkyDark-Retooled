import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFutureFlags } from "../lib/routerFutureFlags";
import { AppProvider } from "../contexts/AppContext";
import { SkydarkDataContext } from "../contexts/SkydarkDataContext";
import { buildDemoSkydarkState } from "../dev/demoSkydarkData";
import type { SkydarkDataState } from "../hooks/useSkydarkData";
import type { Connection } from "home-assistant-js-websocket";
import ListsView from "./ListsView";

const apiMocks = vi.hoisted(() => ({
  setCompleted: vi.fn(async () => ({})),
  refetchLists: vi.fn(async () => {}),
}));

vi.mock("../lib/skyDarkApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/skyDarkApi")>("../lib/skyDarkApi");
  return {
    ...actual,
    serviceSetListItemCompleted: apiMocks.setCompleted,
    serviceCreateList: vi.fn(async () => ({})),
    serviceAddListItem: vi.fn(async () => ({})),
    serviceDeleteList: vi.fn(async () => ({})),
    serviceDeleteListItem: vi.fn(async () => ({})),
  };
});

describe("ListsView item toggle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("persists the checked state through the backend", async () => {
    const data: SkydarkDataState = {
      ...buildDemoSkydarkState(),
      // SAFETY: views only use the connection to decide backend-mode and pass it to mocked API calls.
      connection: {} as unknown as Connection,
    };
    const value = {
      data,
      refetch: vi.fn(async () => {}),
      refetchEvents: vi.fn(async () => {}),
      refetchLists: apiMocks.refetchLists,
    };
    render(
      <MemoryRouter future={routerFutureFlags} initialEntries={["/lists"]}>
        <SkydarkDataContext.Provider value={value}>
          <AppProvider>
            <ListsView />
          </AppProvider>
        </SkydarkDataContext.Provider>
      </MemoryRouter>,
    );

    const markComplete = await screen.findByRole("button", { name: "Mark complete" });
    fireEvent.click(markComplete);
    await waitFor(() => {
      expect(apiMocks.setCompleted).toHaveBeenCalledWith(expect.anything(), "li1", true);
    });
  });
});

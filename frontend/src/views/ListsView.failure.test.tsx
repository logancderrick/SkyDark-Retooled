import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFutureFlags } from "../lib/routerFutureFlags";
import { AppProvider } from "../contexts/AppContext";
import { SkydarkDataContext } from "../contexts/SkydarkDataContext";
import { ToastProvider } from "../contexts/ToastContext";
import { buildDemoSkydarkState } from "../dev/demoSkydarkData";
import type { SkydarkDataState } from "../hooks/useSkydarkData";
import type { Connection } from "home-assistant-js-websocket";
import ListsView from "./ListsView";

const apiMocks = vi.hoisted(() => ({
  addItem: vi.fn(async () => {
    throw new Error("list write failed");
  }),
}));

vi.mock("../lib/skyDarkApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/skyDarkApi")>("../lib/skyDarkApi");
  return {
    ...actual,
    serviceAddListItem: apiMocks.addItem,
    serviceCreateList: vi.fn(async () => ({})),
    serviceDeleteList: vi.fn(async () => ({})),
    serviceDeleteListItem: vi.fn(async () => ({})),
    serviceSetListItemCompleted: vi.fn(async () => ({})),
  };
});

describe("ListsView add-item failure", () => {
  it("shows a toast when the add-item write fails", async () => {
    const data: SkydarkDataState = {
      ...buildDemoSkydarkState(),
      // SAFETY: views only use the connection to decide backend-mode and pass it to mocked API calls.
      connection: {} as unknown as Connection,
    };
    const value = {
      data,
      refetch: vi.fn(async () => {}),
      refetchEvents: vi.fn(async () => {}),
      refetchLists: vi.fn(async () => {}),
    };
    render(
      <MemoryRouter future={routerFutureFlags} initialEntries={["/lists"]}>
        <SkydarkDataContext.Provider value={value}>
          <AppProvider>
            <ToastProvider>
              <ListsView />
            </ToastProvider>
          </AppProvider>
        </SkydarkDataContext.Provider>
      </MemoryRouter>,
    );

    const input = await screen.findByPlaceholderText("Add item");
    fireEvent.change(input, { target: { value: "Eggs" } });
    fireEvent.submit(input.closest("form") as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("list write failed");
    });
  });
});

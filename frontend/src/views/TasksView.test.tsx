import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFutureFlags } from "../lib/routerFutureFlags";
import { AppProvider } from "../contexts/AppContext";
import { SkydarkDataContext } from "../contexts/SkydarkDataContext";
import { buildDemoSkydarkState } from "../dev/demoSkydarkData";
import type { SkydarkDataState } from "../hooks/useSkydarkData";
import type { Connection } from "home-assistant-js-websocket";
import TasksView from "./TasksView";

const apiMocks = vi.hoisted(() => ({
  complete: vi.fn(async () => ({})),
  uncomplete: vi.fn(async () => ({})),
  add: vi.fn(async () => ({})),
  update: vi.fn(async () => ({})),
  del: vi.fn(async () => ({})),
}));

vi.mock("../lib/skyDarkApi", async () => {
  const actual = await vi.importActual<typeof import("../lib/skyDarkApi")>("../lib/skyDarkApi");
  return {
    ...actual,
    serviceCompleteTask: apiMocks.complete,
    serviceUncompleteTask: apiMocks.uncomplete,
    serviceAddTask: apiMocks.add,
    serviceUpdateTask: apiMocks.update,
    serviceDeleteTask: apiMocks.del,
  };
});

function renderTasks() {
  const today = new Date().toISOString().slice(0, 10);
  const data: SkydarkDataState = {
    ...buildDemoSkydarkState(),
    // SAFETY: views only use the connection to decide backend-mode and pass it to mocked API calls.
    connection: {} as unknown as Connection,
    tasks: [
      { id: "t-open", title: "Dishes", assignee_id: "1", frequency: "daily", points: 5, completed_date: null },
      { id: "t-done", title: "Laundry", assignee_id: "1", frequency: "daily", points: 3, completed_date: today },
    ],
  };
  const value = {
    data,
    refetch: vi.fn(async () => {}),
    refetchEvents: vi.fn(async () => {}),
    refetchLists: vi.fn(async () => {}),
  };
  return render(
    <MemoryRouter future={routerFutureFlags} initialEntries={["/tasks"]}>
      <SkydarkDataContext.Provider value={value}>
        <AppProvider>
          <TasksView />
        </AppProvider>
      </SkydarkDataContext.Provider>
    </MemoryRouter>,
  );
}

describe("TasksView task completion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls complete_task for open tasks and uncomplete_task for completed tasks", async () => {
    renderTasks();

    const markComplete = await screen.findByRole("button", { name: "Mark complete" });
    fireEvent.click(markComplete);
    await waitFor(() => {
      expect(apiMocks.complete).toHaveBeenCalledTimes(1);
    });
    expect(apiMocks.complete).toHaveBeenCalledWith(expect.anything(), {
      task_id: "t-open",
      completed_date: expect.any(String),
      points: 5,
    });

    const markIncomplete = screen.getByRole("button", { name: "Mark incomplete" });
    fireEvent.click(markIncomplete);
    await waitFor(() => {
      expect(apiMocks.uncomplete).toHaveBeenCalledWith(expect.anything(), "t-done");
    });
  });
});

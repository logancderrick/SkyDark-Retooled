import { describe, expect, it, vi, beforeAll } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import EventModal from "./EventModal";
import type { FamilyMember } from "../../types/calendar";

const members: FamilyMember[] = [{ id: "1", name: "Alex", color: "#C8E6F5", initial: "A" }];

beforeAll(() => {
  if (!("ResizeObserver" in globalThis)) {
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    (globalThis as Record<string, unknown>).ResizeObserver = ResizeObserverStub;
  }
});

describe("EventModal invalid date handling", () => {
  it("shows an error and does not save when the start time is cleared", () => {
    const onSave = vi.fn();
    render(
      <EventModal
        open
        onClose={() => {}}
        familyMembers={members}
        haCalendarEntityIds={["calendar.test"]}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Team sync" },
    });
    fireEvent.change(screen.getByLabelText("Starts"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(screen.getByRole("alert").textContent).toContain(
      "Please enter a valid start date and time.",
    );
    expect(onSave).not.toHaveBeenCalled();
  });
});

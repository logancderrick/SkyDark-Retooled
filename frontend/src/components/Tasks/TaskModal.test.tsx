import { describe, expect, it, vi, beforeAll } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import TaskModal from "./TaskModal";
import type { FamilyMember } from "../../types/calendar";

vi.mock("@emoji-mart/react", () => ({
  default: () => null,
}));

vi.mock("../../contexts/AppContext", () => ({
  useAppContext: () => ({ settings: { themePreference: "light" } }),
}));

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

const members: FamilyMember[] = [{ id: "1", name: "Alex", color: "#C8E6F5", initial: "A" }];

describe("TaskModal", () => {
  it("renders Title as the first text input with the Add action in the footer", () => {
    const { container } = render(
      <TaskModal open onClose={() => {}} familyMembers={members} onSave={() => {}} />,
    );

    const form = container.querySelector("form");
    const firstText = form?.querySelector('input[type="text"]');
    expect(firstText?.getAttribute("placeholder")).toBe("Task title");
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
  });

  it("collapses the emoji picker by default and expands it on click", () => {
    const { container } = render(
      <TaskModal open onClose={() => {}} familyMembers={members} onSave={() => {}} />,
    );

    expect(container.querySelector("#emoji-picker-panel")).toBeNull();

    const trigger = screen.getByRole("button", { name: "Choose emoji" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector("#emoji-picker-panel")).toBeTruthy();
  });

  it("resets the emoji picker to collapsed when reopened", () => {
    const { container, rerender } = render(
      <TaskModal open onClose={() => {}} familyMembers={members} onSave={() => {}} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Choose emoji" }));
    expect(container.querySelector("#emoji-picker-panel")).toBeTruthy();

    rerender(<TaskModal open={false} onClose={() => {}} familyMembers={members} onSave={() => {}} />);
    rerender(<TaskModal open onClose={() => {}} familyMembers={members} onSave={() => {}} />);

    expect(container.querySelector("#emoji-picker-panel")).toBeNull();
  });
});

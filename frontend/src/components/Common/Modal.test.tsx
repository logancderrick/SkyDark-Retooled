import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import Modal from "./Modal";

describe("Modal close affordance", () => {
  it("center variant shows an X close button instead of a back arrow", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Create list">
        <p>body</p>
      </Modal>,
    );

    const close = screen.getByRole("button", { name: "Close" });
    expect(close.textContent).not.toContain("←");

    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("slideRight variant keeps the back arrow close button", () => {
    render(
      <Modal open onClose={() => {}} title="Add Task" variant="slideRight">
        <p>body</p>
      </Modal>,
    );

    const close = screen.getByRole("button", { name: "Close" });
    expect(close.textContent).toContain("←");
  });

  it("renders a footer slot outside the scrollable body", () => {
    render(
      <Modal open onClose={() => {}} title="Add reward" variant="slideRight" footer={<button type="button">Add</button>}>
        <p>body</p>
      </Modal>,
    );

    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
  });

  it("center variant still renders the rightAction next to the X close button", () => {
    render(
      <Modal open onClose={() => {}} title="Create list" rightAction={<button type="button">Edit</button>}>
        <p>body</p>
      </Modal>,
    );

    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });
});

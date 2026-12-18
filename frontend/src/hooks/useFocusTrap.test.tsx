import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { useFocusTrap } from "./useFocusTrap";

function Modal({ onEscape }: { onEscape?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(true, ref, onEscape);
  return (
    <div ref={ref}>
      <button type="button">Close</button>
      <input aria-label="name" />
    </div>
  );
}

describe("useFocusTrap", () => {
  it("calls onEscape when Escape is pressed", () => {
    const onEscape = vi.fn();
    render(<Modal onEscape={onEscape} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("does not steal focus back to the first focusable when an inline onEscape changes", async () => {
    const { rerender, getByLabelText, getByRole } = render(<Modal onEscape={() => {}} />);
    const input = getByLabelText("name") as HTMLInputElement;
    const close = getByRole("button", { name: "Close" });

    // Initial mount focuses the first focusable (the Close button) via requestAnimationFrame.
    await waitFor(() => expect(document.activeElement).toBe(close));

    // Move focus into an input that is NOT the first focusable.
    input.focus();
    expect(document.activeElement).toBe(input);

    // Re-render with a brand-new inline onEscape closure. This must not re-run the trap effect.
    rerender(<Modal onEscape={() => {}} />);

    // Give any (buggy) requestAnimationFrame time to fire before asserting focus is unchanged.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.activeElement).toBe(input);
  });
});

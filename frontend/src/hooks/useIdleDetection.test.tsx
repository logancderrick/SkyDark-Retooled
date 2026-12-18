import { describe, expect, it, vi, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useIdleDetection } from "./useIdleDetection";

function Probe({ idleMinutes, enabled }: { idleMinutes: number; enabled: boolean }) {
  const { isIdle, reset } = useIdleDetection(idleMinutes, enabled);
  return (
    <div>
      <span data-testid="idle">{String(isIdle)}</span>
      <button type="button" onClick={reset}>
        reset
      </button>
    </div>
  );
}

describe("useIdleDetection", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reset() reschedules the idle timer so isIdle can still become true", () => {
    vi.useFakeTimers();
    render(<Probe idleMinutes={1} enabled />);
    expect(screen.getByTestId("idle").textContent).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "reset" }));

    act(() => {
      vi.advanceTimersByTime(61_000);
    });

    expect(screen.getByTestId("idle").textContent).toBe("true");
  });
});

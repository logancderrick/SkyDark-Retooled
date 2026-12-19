import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFutureFlags } from "../../lib/routerFutureFlags";
import { AppProvider } from "../../contexts/AppContext";
import { SkydarkDataContext } from "../../contexts/SkydarkDataContext";
import { buildDemoSkydarkState } from "../../dev/demoSkydarkData";
import type { SkydarkDataState } from "../../hooks/useSkydarkData";
import Header from "./Header";

function renderHeader() {
  const data: SkydarkDataState = buildDemoSkydarkState();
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
          <Header />
        </AppProvider>
      </SkydarkDataContext.Provider>
    </MemoryRouter>,
  );
}

/** Simulate an iframe by making `window.self !== window.top`; add the HA root
 *  so the real `isInHaIframe()` helper reports a same-origin HA parent. */
function withHaIframe(fn: () => void) {
  const selfDescriptor = Object.getOwnPropertyDescriptor(window, "self");
  const ha = document.createElement("home-assistant");
  document.body.appendChild(ha);
  Object.defineProperty(window, "self", { value: {}, configurable: true });
  try {
    fn();
  } finally {
    if (selfDescriptor) Object.defineProperty(window, "self", selfDescriptor);
    ha.remove();
  }
}

describe("Header HA sidebar/header toggle", () => {
  it("does not render the HA chrome toggle outside an HA iframe", () => {
    renderHeader();

    expect(
      screen.queryByRole("button", { name: /Home Assistant sidebar/ }),
    ).toBeNull();
  });

  it("renders the HA chrome toggle in an HA iframe and hides it on phone", () => {
    withHaIframe(() => {
      renderHeader();
      const toggle = screen.getByRole("button", {
        name: /Home Assistant sidebar/,
      });
      expect(toggle.className).toContain("phone:hidden");
    });
  });
});

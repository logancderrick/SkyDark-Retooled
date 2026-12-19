import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { routerFutureFlags } from "../../lib/routerFutureFlags";
import { AppProvider } from "../../contexts/AppContext";
import { SkydarkDataContext } from "../../contexts/SkydarkDataContext";
import { buildDemoSkydarkState } from "../../dev/demoSkydarkData";
import type { SkydarkDataState } from "../../hooks/useSkydarkData";
import Header from "./Header";

const hideChrome = vi.hoisted(() => ({
  inIframe: false,
  hidden: false,
  toggle: vi.fn(),
  onStateChange: vi.fn(() => () => {}),
}));

vi.mock("../../lib/hideHaChrome", () => ({
  isInHaIframe: () => hideChrome.inIframe,
  isHaChromeHidden: () => hideChrome.hidden,
  toggleHaChrome: hideChrome.toggle,
  onHaChromeStateChange: hideChrome.onStateChange,
}));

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

describe("Header HA sidebar/header toggle", () => {
  it("does not render the HA chrome toggle outside an HA iframe", () => {
    hideChrome.inIframe = false;
    renderHeader();

    expect(
      screen.queryByRole("button", { name: /Home Assistant sidebar/ }),
    ).toBeNull();
  });

  it("renders the HA chrome toggle when embedded in an HA iframe", () => {
    hideChrome.inIframe = true;
    renderHeader();

    expect(
      screen.getByRole("button", { name: /Home Assistant sidebar/ }),
    ).toBeDefined();
  });
});

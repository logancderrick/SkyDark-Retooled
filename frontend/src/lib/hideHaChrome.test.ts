import { describe, expect, it } from "vitest";
import { isInHaIframe } from "./hideHaChrome";

/**
 * jsdom cannot host a real nested browsing context, so we simulate an iframe by
 * decoupling `window.self` from `window.top`. The HA case additionally adds the
 * `<home-assistant>` root that a same-origin HA parent document exposes.
 */
function withSimulatedIframe(haRoot: boolean, fn: () => void) {
  const selfDescriptor = Object.getOwnPropertyDescriptor(window, "self");
  const ha = haRoot ? document.createElement("home-assistant") : null;
  if (ha) document.body.appendChild(ha);
  Object.defineProperty(window, "self", { value: {}, configurable: true });
  try {
    fn();
  } finally {
    if (selfDescriptor) Object.defineProperty(window, "self", selfDescriptor);
    ha?.remove();
  }
}

describe("isInHaIframe", () => {
  it("is false at the top level (not embedded)", () => {
    expect(isInHaIframe()).toBe(false);
  });

  it("is false inside a non-Home-Assistant iframe", () => {
    withSimulatedIframe(false, () => {
      expect(isInHaIframe()).toBe(false);
    });
  });

  it("is true inside a same-origin Home Assistant iframe", () => {
    withSimulatedIframe(true, () => {
      expect(isInHaIframe()).toBe(true);
    });
  });
});

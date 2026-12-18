import { describe, expect, it, vi, afterEach } from "vitest";
import { getHAConnection, clearHAConnection } from "./haConnection";

const wsMocks = vi.hoisted(() => ({
  createConnection: vi.fn(),
  getAuth: vi.fn(async () => ({})),
  createLongLivedTokenAuth: vi.fn(() => ({})),
}));

vi.mock("home-assistant-js-websocket", () => ({
  createConnection: wsMocks.createConnection,
  getAuth: wsMocks.getAuth,
  createLongLivedTokenAuth: wsMocks.createLongLivedTokenAuth,
  ERR_HASS_HOST_REQUIRED: "ERR_HASS_HOST_REQUIRED",
  ERR_INVALID_AUTH: "ERR_INVALID_AUTH",
}));

describe("haConnection clearHAConnection", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("closes a connection that resolves after clearHAConnection was called", async () => {
    // Bypass the local-Vite OAuth block so the code path reaches createConnection.
    vi.stubEnv("VITE_HASS_URL", "http://ha.local");

    let resolveConnection!: (conn: unknown) => void;
    const pendingConnection = new Promise<unknown>((resolve) => {
      resolveConnection = resolve;
    });
    wsMocks.createConnection.mockReturnValueOnce(pendingConnection);

    const fakeConn = {
      close: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    const pending = getHAConnection(); // start without awaiting
    clearHAConnection();

    resolveConnection(fakeConn);
    await pending;

    expect(fakeConn.close).toHaveBeenCalledTimes(1);
    expect(fakeConn.addEventListener).not.toHaveBeenCalled();
  });
});

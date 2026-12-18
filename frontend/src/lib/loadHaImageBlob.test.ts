import { describe, it, expect, vi, afterEach } from "vitest";
import { loadHaImageAsBlobUrl } from "./loadHaImageBlob";

vi.mock("./haAuth", () => ({
  getHassAccessToken: vi.fn(() => "test-jwt"),
}));

describe("loadHaImageAsBlobUrl", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.clearAllMocks();
  });

  it("stops the retry loop after a 401 from the authoritative host", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    } as Response);
    global.fetch = fetchMock;

    const url = await loadHaImageAsBlobUrl("/media/local/x.jpg", null);

    expect(url).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

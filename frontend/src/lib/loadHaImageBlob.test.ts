import { describe, it, expect, vi, afterEach } from "vitest";
import { loadHaImageAsBlobUrl } from "./loadHaImageBlob";

vi.mock("./haAuth", () => ({
  getHassAccessToken: vi.fn(() => "test-jwt"),
}));

describe("loadHaImageAsBlobUrl", () => {
  const originalFetch = global.fetch;
  const originalCreateObjectURL = URL.createObjectURL;

  afterEach(() => {
    global.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    vi.clearAllMocks();
  });

  it("continues past a cookie-only 401 and succeeds with the Bearer fallback", async () => {
    const createSpy = vi.fn(() => "blob:mock-1");
    URL.createObjectURL = createSpy;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 401 } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        blob: async () => new Blob(["img"], { type: "image/jpeg" }),
        headers: new Headers({ "content-type": "image/jpeg" }),
      } as Response);
    global.fetch = fetchMock;

    const url = await loadHaImageAsBlobUrl("/media/local/x.jpg", null);

    expect(url).toBe("blob:mock-1");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // The second attempt must send the Bearer header.
    const secondInit = fetchMock.mock.calls[1][1] as { headers?: HeadersInit };
    expect(secondInit?.headers).toEqual({ Authorization: "Bearer test-jwt" });
  });

  it("stops after a 401 on an already-authenticated (Bearer) attempt", async () => {
    const fetchMock = vi
      .fn()
      // cookie-only plain URL first (not authenticated) — should be retried
      .mockResolvedValueOnce({ ok: false, status: 401 } as Response)
      // same URL with Bearer — now authenticated, so stop
      .mockResolvedValue({ ok: false, status: 401 } as Response);
    global.fetch = fetchMock;

    const url = await loadHaImageAsBlobUrl("/media/local/x.jpg", null);

    expect(url).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

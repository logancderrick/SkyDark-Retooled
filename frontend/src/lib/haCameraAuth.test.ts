import { describe, it, expect } from "vitest";
import type { Connection } from "home-assistant-js-websocket";
import {
  buildCameraProxyStreamUrl,
  parseCameraTokenFromEntityPicture,
} from "./haCameraAuth";

const conn = {} as Connection;

describe("parseCameraTokenFromEntityPicture", () => {
  it("extracts the short-lived token from relative and absolute entity_picture URLs", () => {
    expect(parseCameraTokenFromEntityPicture("/api/camera_proxy/camera.x?token=abc")).toBe("abc");
    expect(
      parseCameraTokenFromEntityPicture("http://localhost:8123/api/camera_proxy/camera.x?token=abc")
    ).toBe("abc");
  });

  it("returns undefined when there is no token", () => {
    expect(parseCameraTokenFromEntityPicture("/api/camera_proxy/camera.x")).toBeUndefined();
    expect(parseCameraTokenFromEntityPicture(null)).toBeUndefined();
    expect(parseCameraTokenFromEntityPicture(undefined)).toBeUndefined();
  });
});

describe("buildCameraProxyStreamUrl", () => {
  it("prefers the entity_picture token and never appends access_token", () => {
    const url = buildCameraProxyStreamUrl(
      "camera.front_door",
      conn,
      "/api/camera_proxy/camera.front_door?token=shortlived"
    );
    expect(url).toContain("/api/camera_proxy_stream/camera.front_door");
    expect(url).toContain("token=shortlived");
    expect(url).not.toContain("access_token");
    // Exactly one token param, no duplication.
    expect(url.match(/token=/g)).toHaveLength(1);
  });

  it("builds a bare proxy path when there is no token and no bearer", () => {
    const url = buildCameraProxyStreamUrl("camera.front_door", conn, null);
    expect(url).toContain("/api/camera_proxy_stream/camera.front_door");
    expect(url).not.toContain("?");
  });
});

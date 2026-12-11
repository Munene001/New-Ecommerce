import { describe, it, expect } from "vitest";
import { clientIpFrom } from "./clientIp";

const h = (values: Record<string, string>) => new Headers(values);

describe("clientIpFrom", () => {
  it("prefers Cloudflare's visitor IP", () => {
    expect(
      clientIpFrom(
        h({
          "cf-connecting-ip": "2c0f:34c0:11fc:8600:cafe:cfbe:21:74ce",
          "x-forwarded-for": "2c0f:34c0:11fc:8600:cafe:cfbe:21:74ce, 162.158.231.138",
        }),
      ),
    ).toBe("2c0f:34c0:11fc:8600:cafe:cfbe:21:74ce");
  });

  it("takes the first entry of x-forwarded-for (the chain from production)", () => {
    expect(
      clientIpFrom(h({ "x-forwarded-for": "2c0f:34c0:11fc:8600:cafe:cfbe:21:74ce, 162.158.231.138" })),
    ).toBe("2c0f:34c0:11fc:8600:cafe:cfbe:21:74ce");
    expect(clientIpFrom(h({ "x-forwarded-for": " 41.90.1.2 ,10.0.0.1" }))).toBe("41.90.1.2");
  });

  it("falls back to x-real-ip", () => {
    expect(clientIpFrom(h({ "x-real-ip": "41.90.1.2" }))).toBe("41.90.1.2");
  });

  it("returns null when there is no IP", () => {
    expect(clientIpFrom(h({}))).toBeNull();
    expect(clientIpFrom(h({ "x-forwarded-for": " , " }))).toBeNull();
  });

  it("never returns more than 45 characters (the column size)", () => {
    const long = "a".repeat(100);
    expect(clientIpFrom(h({ "x-forwarded-for": long }))?.length).toBe(45);
  });
});

import { describe, it, expect } from "vitest";
import { cookieDomainFor } from "./cookieDomain";

const prod = { isProduction: true, cookieDomain: ".paziatech.co.ke" };

describe("cookieDomainFor", () => {
  describe("production, PaziaTech hosts: unchanged (shared domain)", () => {
    it.each([
      "paziatech.co.ke",
      "www.paziatech.co.ke",
      "staging.paziatech.co.ke",
      "yobra.paziatech.co.ke",
      "my-shop-123.paziatech.co.ke",
      "YOBRA.PaziaTech.co.ke",
      "yobra.paziatech.co.ke:443",
      "yobra.paziatech.co.ke.",
    ])("%s -> .paziatech.co.ke", (host) => {
      expect(cookieDomainFor(host, prod)).toBe(".paziatech.co.ke");
    });
  });

  describe("production, custom domains: host-only (no domain)", () => {
    it.each([
      "lunaria.co.ke",
      "www.lunaria.co.ke",
      "shop.example.com",
      "customshop.localhost:3000",
      // Look-alikes must not get the shared cookie.
      "evilpaziatech.co.ke",
      "paziatech.co.ke.evil.com",
    ])("%s -> undefined", (host) => {
      expect(cookieDomainFor(host, prod)).toBeUndefined();
    });
  });

  it("production, unknown host: keeps the shared domain (old behaviour)", () => {
    expect(cookieDomainFor("", prod)).toBe(".paziatech.co.ke");
    expect(cookieDomainFor(null, prod)).toBe(".paziatech.co.ke");
    expect(cookieDomainFor(undefined, prod)).toBe(".paziatech.co.ke");
  });

  it("development: never sets a domain", () => {
    const dev = { isProduction: false, cookieDomain: ".paziatech.co.ke" };
    expect(cookieDomainFor("yobra.localhost:3000", dev)).toBeUndefined();
    expect(cookieDomainFor("yobra.paziatech.co.ke", dev)).toBeUndefined();
    expect(cookieDomainFor("lunaria.co.ke", dev)).toBeUndefined();
  });

  it("uses COOKIE_DOMAIN as configured, with or without the leading dot", () => {
    expect(
      cookieDomainFor("a.example.org", { isProduction: true, cookieDomain: "example.org" }),
    ).toBe("example.org");
    expect(
      cookieDomainFor("paziatech.co.ke", { isProduction: true, cookieDomain: ".example.org" }),
    ).toBeUndefined();
  });
});

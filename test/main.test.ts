import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { manifest } from "../manifest.ts";
import * as main from "../src/main.ts";
import { install, uninstall, RETIRED_MESSAGE } from "../src/main.ts";
import { PostmarkErrorCode } from "../src/error.ts";

describe("postmark manifest", () => {
  test("slug is 'postmark'", () => {
    expect(manifest.slug).toBe("postmark");
  });

  test("attribution.trailblazer is omitted (platform-assigned)", () => {
    expect(manifest.attribution?.trailblazer).toBeUndefined();
  });

  test("the only permission is authenticated send for the postmark-api role", () => {
    expect(manifest.permissions).toEqual([{ domain: "egress", action: "authenticated_send", qualifier: ["postmark-api"] }]);
  });

  test("declares no hooks and no webhookIngress", () => {
    expect(manifest.hooks).toBeUndefined();
    expect((manifest as Record<string, unknown>)["webhookIngress"]).toBeUndefined();
  });

  test("requires one postmark-api bearer credential on the postmark issuer, held to api.postmarkapp.com and /email", () => {
    expect(manifest.requires).toEqual([
      { role: "postmark-api", issuer: "postmark", shape: "bearer", destination_hosts: ["api.postmarkapp.com"], destination_path_prefix: "/email" },
    ]);
    const text = readFileSync(join(import.meta.dir, "..", "manifest.ts"), "utf8");
    expect(text).not.toContain("PENDING platform support");
  });
});

describe("postmark install (retired)", () => {
  test("refuses with POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE whatever it is given", async () => {
    const inputs = [[], [{ config: { POSTMARK_SERVER_TOKEN: "pm_live_server_xyz" } }], [{}, {}]];
    for (const args of inputs) {
      let e: unknown;
      try {
        await install(...args);
      } catch (x) {
        e = x;
      }
      expect((e as { code?: string }).code).toBe(PostmarkErrorCode.CREDENTIAL_BROKER_UNAVAILABLE);
      expect((e as Error).message).toBe(RETIRED_MESSAGE);
    }
  });

  test("uninstall is a harmless no-op", () => {
    expect(uninstall()).toBeUndefined();
  });

  test("main.ts re-exports the outbound seam", () => {
    for (const k of ["sendEmail", "refusingSender", "POSTMARK_API_ROLE"]) {
      expect((main as Record<string, unknown>)[k]).toBeDefined();
    }
  });
});

describe("no vendor-credential custody in src", () => {
  const srcDir = join(import.meta.dir, "..", "src");
  const files = readdirSync(srcDir).filter((f) => f.endsWith(".ts"));

  test("src has files to check", () => {
    expect(files).toContain("outbound.ts");
  });

  test("no src file mentions kibo, client_secret, refresh_token, Authorization or process.env", () => {
    const offenders: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(srcDir, f), "utf8");
      const needles = f === "route-sender.ts" ? [/kibo/i, /client_secret/i, /refresh_token/i, /process\.env/] : [/kibo/i, /client_secret/i, /refresh_token/i, /authorization/i, /process\.env/];
      for (const needle of needles) {
        if (needle.test(text)) offenders.push(`${f}: ${needle}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  test("route-sender.ts sends authorization only as the plugin token to the platform route, and never names the Postmark token header", () => {
    const text = readFileSync(join(srcDir, "route-sender.ts"), "utf8");
    expect(text).toContain("authorization: `Bearer ${ctx.pluginToken}`");
    expect(text).not.toMatch(/api\.postmarkapp\.com/);
    expect(text).not.toMatch(/x-postmark-server-token/i);
  });

  test("outbound.ts does not import the extension client or call fetch", () => {
    const text = readFileSync(join(srcDir, "outbound.ts"), "utf8");
    expect(text).not.toContain("@k9o/extension-runtime");
    expect(/\bfetch\s*\(/.test(text)).toBe(false);
  });
});

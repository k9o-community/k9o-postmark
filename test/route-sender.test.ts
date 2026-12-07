import { describe, expect, test } from "bun:test";
import { createRouteSender } from "../src/route-sender.ts";
import { sendEmail, POSTMARK_API_ORIGIN } from "../src/outbound.ts";

const CTX = { baseUrl: "https://gw.example.test", projectSlug: "proj", extensionSlug: "postmark", pluginToken: "tok-plugin-abc" };

function fakeFetch(reply: { ok?: boolean; status?: number; body: unknown }) {
  const calls: { url: string; init: { method: string; headers: Record<string, string>; body: string } }[] = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body: string }) => {
    calls.push({ url, init });
    return { ok: reply.ok ?? true, status: reply.status ?? 200, text: async () => (typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body)) };
  };
  return { f, calls };
}
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

describe("createRouteSender", () => {
  test("posts an absolute url on the pinned host to the credential route with the plugin token, and decodes the reply", async () => {
    const { f, calls } = fakeFetch({ body: { data: { status: 200, headers: { "content-type": "application/json" }, body: b64('{"MessageID":"m_1"}'), bodyEncoding: "base64" } } });
    const out = await sendEmail({ To: "a@example.test", Subject: "s", HtmlBody: "<p>x</p>" }, createRouteSender(CTX, POSTMARK_API_ORIGIN, f));
    expect(out).toMatchObject({ MessageID: "m_1" });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://gw.example.test/@proj/extensions/postmark/credentials/postmark-api/send");
    expect(calls[0]!.init.headers.authorization).toBe("Bearer tok-plugin-abc");
    const sent = JSON.parse(calls[0]!.init.body);
    expect(sent).toMatchObject({ method: "POST", url: "https://api.postmarkapp.com/email" });
    // the credential is never in what this code sends: no authorization header goes to Postmark
    expect(JSON.stringify(sent.headers ?? {}).toLowerCase()).not.toContain("authorization");
  });

  test.each(["https://evil.test/email", "//evil.test/email", "email", "/a/../b", "/a/./b", "/a\\b", "/a\nb", ""])("refuses target %j before any call", async (target) => {
    const { f, calls } = fakeFetch({ body: {} });
    await expect(createRouteSender(CTX, POSTMARK_API_ORIGIN, f).send("postmark-api", { method: "GET", url: target })).rejects.toMatchObject({ code: "POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE" });
    expect(calls).toHaveLength(0);
  });

  test("a platform refusal carries its status and code only, not its message", async () => {
    const { f } = fakeFetch({ ok: false, status: 403, body: { error: { code: "K9O_EXTENSION_PERMISSION_DENIED", message: "leaks tok-plugin-abc" } } });
    const err = await createRouteSender(CTX, POSTMARK_API_ORIGIN, f).send("postmark-api", { method: "GET", url: "/email" }).catch((e) => e);
    expect(err.details).toEqual({ platformStatus: 403, platformCode: "K9O_EXTENSION_PERMISSION_DENIED" });
    expect(JSON.stringify(err.details) + err.message).not.toContain("tok-plugin-abc");
  });

  test("an unreadable reply is refused", async () => {
    const { f } = fakeFetch({ body: "<html>" });
    await expect(createRouteSender(CTX, POSTMARK_API_ORIGIN, f).send("postmark-api", { method: "GET", url: "/email" })).rejects.toMatchObject({ code: "POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE" });
  });

  test("the upstream status passes through for sendEmail's own mapping (a non-2xx becomes POSTMARK_INTERNAL_ERROR carrying the status)", async () => {
    const { f } = fakeFetch({ body: { data: { status: 401, headers: {}, body: b64("{}"), bodyEncoding: "base64" } } });
    await expect(sendEmail({ To: "a@example.test", Subject: "s", HtmlBody: "h" }, createRouteSender(CTX, POSTMARK_API_ORIGIN, f))).rejects.toMatchObject({ code: "POSTMARK_INTERNAL_ERROR", details: { status: 401 } });
  });

  test("refuses an origin with a port or a path", () => {
    for (const o of ["https://api.postmarkapp.com:8443", "https://api.postmarkapp.com/v1", "http://api.postmarkapp.com"]) {
      expect(() => createRouteSender(CTX, o)).toThrow();
    }
  });
});

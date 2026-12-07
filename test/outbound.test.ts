import { describe, expect, test } from "bun:test";
import {
  sendEmail,
  refusingSender,
  POSTMARK_API_ROLE,
  DEFAULT_FROM,
  type AuthenticatedSender,
  type SenderRequest,
  type SenderResponse,
} from "../src/outbound.ts";
import { ExtensionError } from "../src/error.ts";

type Call = { role: string; request: SenderRequest };

function fakeSender(
  res: Partial<SenderResponse> | ((r: SenderRequest) => Partial<SenderResponse>),
): { sender: AuthenticatedSender; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    sender: {
      async send(role, request) {
        calls.push({ role, request });
        const r = typeof res === "function" ? res(request) : res;
        return { status: 200, headers: {}, body: "", ...r };
      },
    },
  };
}

async function err(p: Promise<unknown>): Promise<ExtensionError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ExtensionError);
    return e as ExtensionError;
  }
  throw new Error("expected rejection");
}

const RESULT = {
  MessageID: "msg_001",
  SubmittedAt: "2026-05-15T00:00:00Z",
  To: "user@example.com",
  ErrorCode: 0,
  Message: "OK",
};
const OK = { status: 200, body: JSON.stringify(RESULT) };
const BASE = { To: "user@example.com", Subject: "Hello", HtmlBody: "<p>Hi</p>" };

describe("sendEmail request shape", () => {
  test("POST /email with defaults, no credential header", async () => {
    const { sender, calls } = fakeSender(OK);
    const out = await sendEmail(BASE, sender);
    expect(out).toEqual(RESULT);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.role).toBe(POSTMARK_API_ROLE);
    expect(POSTMARK_API_ROLE).toBe("postmark-api");
    const r = calls[0]!.request;
    expect(r.method).toBe("POST");
    expect(r.url).toBe("/email");
    expect(r.url.includes("://")).toBe(false);
    expect(r.headers).toEqual({ "Content-Type": "application/json", Accept: "application/json" });
    const names = Object.keys(r.headers!).map((h) => h.toLowerCase());
    expect(names).not.toContain("authorization");
    expect(names.some((n) => n.includes("token"))).toBe(false);
    expect(names.some((n) => n.includes("api-key"))).toBe(false);
    expect(JSON.parse(r.body!)).toEqual({
      From: DEFAULT_FROM,
      To: "user@example.com",
      Subject: "Hello",
      HtmlBody: "<p>Hi</p>",
      MessageStream: "outbound",
    });
  });

  test("explicit From, ReplyTo and MessageStream pass through", async () => {
    const { sender, calls } = fakeSender(OK);
    await sendEmail(
      { ...BASE, From: "me@x.io", ReplyTo: "help@x.io", MessageStream: "broadcast" },
      sender,
    );
    expect(JSON.parse(calls[0]!.request.body!)).toEqual({
      From: "me@x.io",
      To: "user@example.com",
      Subject: "Hello",
      HtmlBody: "<p>Hi</p>",
      MessageStream: "broadcast",
      ReplyTo: "help@x.io",
    });
  });
});

describe("sendEmail response and error mapping", () => {
  const run = (res: Partial<SenderResponse>) => sendEmail(BASE, fakeSender(res).sender);

  test("non-2xx -> POSTMARK_INTERNAL_ERROR keeping the legacy message shape", async () => {
    for (const status of [401, 422, 429, 500]) {
      const e = await err(run({ status, body: "nope" }));
      expect(e.code).toBe("POSTMARK_INTERNAL_ERROR");
      expect(e.message).toBe(`Postmark API error ${status}: nope`);
      expect(e.details?.["status"]).toBe(status);
    }
  });

  test("empty error body keeps the legacy placeholder", async () => {
    const e = await err(run({ status: 500, body: "" }));
    expect(e.message).toBe("Postmark API error 500: (unreadable body)");
  });

  test("non-JSON 2xx -> POSTMARK_INTERNAL_ERROR", async () => {
    expect((await err(run({ status: 200, body: "<html>" }))).code).toBe("POSTMARK_INTERNAL_ERROR");
    expect((await err(run({ status: 200, body: "" }))).code).toBe("POSTMARK_INTERNAL_ERROR");
  });
});

describe("refusingSender (production default)", () => {
  test("rejects with POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE and makes no fetch", async () => {
    const realFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response("{}");
    }) as unknown as typeof fetch;
    try {
      const direct = await err(refusingSender.send(POSTMARK_API_ROLE, { method: "POST", url: "/email" }));
      expect(direct.code).toBe("POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE");
      expect(direct.message).toContain("authenticated-send");

      expect((await err(sendEmail(BASE, refusingSender))).code).toBe("POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE");
      // Default argument is the refusing sender too.
      expect((await err(sendEmail(BASE))).code).toBe("POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE");
      expect(fetchCalls).toBe(0);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

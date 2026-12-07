/**
 * k9o-postmark — outbound Postmark REST operations behind the credential seam.
 *
 * No code in this file reads, stores, decrypts or forwards a vendor
 * credential. Every request is handed to an injected `AuthenticatedSender`
 * which mirrors the platform oracle verb `authenticated_send(role, request)`:
 * the extension builds the canonical request (method, path-relative url,
 * non-secret headers, body); the platform attaches the credential inside its
 * own boundary, sends the request to the destination the install's descriptor
 * binds (never one the extension names), and returns only the downstream
 * response.
 *
 * That verb is not extension-callable yet, so the production default
 * (`refusingSender`) refuses every call with
 * POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE. It performs no network I/O.
 *
 * Operations: send_email (POST /email).
 */

import { ExtensionError, PostmarkErrorCode } from "./error.ts";

// ---------------------------------------------------------------------------
// Seam
// ---------------------------------------------------------------------------

/** Credential role name the install descriptor binds for Postmark API calls. */
export const POSTMARK_API_ROLE = "postmark-api";

/** The one host the `postmark-api` binding pins (`destination_hosts` in the manifest). */
export const POSTMARK_API_ORIGIN = "https://api.postmarkapp.com";

export type SenderRequest = {
  method: string;
  /**
   * Path-relative request target (e.g. `/email`). The destination host is
   * bound by the install; the route sender prefixes `POSTMARK_API_ORIGIN` and
   * refuses a target that names a host.
   */
  url: string;
  headers?: Record<string, string>;
  body?: string;
};

export type SenderResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

/** Mirrors the oracle verb `authenticated_send(role, request)`. */
export interface AuthenticatedSender {
  send(role: string, request: SenderRequest): Promise<SenderResponse>;
}

/** Production default: refuses until the platform verb exists. */
export const refusingSender: AuthenticatedSender = {
  async send(): Promise<SenderResponse> {
    throw new ExtensionError(
      PostmarkErrorCode.CREDENTIAL_BROKER_UNAVAILABLE,
      "Postmark calls require the platform's authenticated-send verb, which is not available yet. " +
        "No request was made.",
    );
  },
};

// ---------------------------------------------------------------------------
// send_email
// ---------------------------------------------------------------------------

/** Default sender identity (non-secret), unchanged from the pre-seam code. */
export const DEFAULT_FROM = "noreply@notifications.kilimanjaro.dev";

/** Transactional stream, the Postmark default. */
export const DEFAULT_MESSAGE_STREAM = "outbound";

export type SendEmailOptions = {
  To: string;
  Subject: string;
  HtmlBody: string;
  From?: string;
  ReplyTo?: string;
  MessageStream?: string;
};

export type EmailResult = {
  MessageID: string;
  SubmittedAt: string;
  To: string;
  ErrorCode: number;
  Message: string;
};

/**
 * sendEmail — send via the Postmark single-message API.
 *
 * Builds POST /email and hands it to the sender. MessageStream defaults to
 * "outbound" (transactional stream). The default sender refuses; no
 * credential is held here.
 */
export async function sendEmail(
  opts: SendEmailOptions,
  sender: AuthenticatedSender = refusingSender,
): Promise<EmailResult> {
  const res = await sender.send(POSTMARK_API_ROLE, {
    method: "POST",
    url: "/email",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      From: opts.From ?? DEFAULT_FROM,
      To: opts.To,
      Subject: opts.Subject,
      HtmlBody: opts.HtmlBody,
      MessageStream: opts.MessageStream ?? DEFAULT_MESSAGE_STREAM,
      ...(opts.ReplyTo ? { ReplyTo: opts.ReplyTo } : {}),
    }),
  });

  if (res.status < 200 || res.status >= 300) {
    throw new ExtensionError(
      PostmarkErrorCode.INTERNAL_ERROR,
      `Postmark API error ${res.status}: ${res.body || "(unreadable body)"}`,
      { status: res.status },
    );
  }

  try {
    return JSON.parse(res.body) as EmailResult;
  } catch {
    throw new ExtensionError(
      PostmarkErrorCode.INTERNAL_ERROR,
      `Postmark returned a non-JSON response (${res.status}).`,
      { status: res.status },
    );
  }
}

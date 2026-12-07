/**
 * k9o-postmark — Postmark email delivery connector.
 *
 * Pattern A: Simple API connector (outbound-only; no project data access).
 *
 * This package holds NO vendor credential.
 * Outbound calls (sendEmail, src/outbound.ts) build POST /email and hand it
 * to an AuthenticatedSender. In the sandbox function (src/background.ts) that is the platform's authenticated-send route;
 * the default sender still refuses. Install handling is retired.
 *
 * The `postmark-api` role uses the `postmark` issuer: the platform places the server token in `X-Postmark-Server-Token` itself
 * (the issuer registry owns the placement; this package never names the header), and the binding is held to host
 * `api.postmarkapp.com` and path prefix `/email`.
 *
 * No `hooks` declared: the validator refuses hooks without
 * surfaces.runtime_api.function, which this package does not have. The
 * enable/purge handlers it used to name had no implementation in src/.
 */

import type { Manifest } from "@k9o/extension-manifest";
import { MANIFEST_VERSION_V2_LAUNCH } from "@k9o/extension-manifest";

type ListingExtension = {
  listing: {
    tagline: string;
    summary: string;
    description: string;
    appIconUrl?: string;
    bannerUrl?: string;
    previewUrls?: readonly string[];
    categories_secondary: readonly string[];
    keywords: readonly string[];
    // appIconUrl, bannerUrl and previewUrls are not declared: the validator requires an https:// URL and the
    // `/brand/extensions/postmark/...` paths are not one. Declare them with the real asset host once it exists.
  };
};

export const manifest: Manifest & ListingExtension = {
  manifest_version: MANIFEST_VERSION_V2_LAUNCH,
  slug: "postmark",
  name: "Postmark",
  version: "1.0.2",
  publisher: {
    name: "Kilimanjaro",
    url: "https://kilimanjaro.dev"
  },
  description:
    "Send transactional emails via Postmark. High deliverability for password resets, receipts, and alerts — triggered from Pathmaker Workflows.",
  permissions: [{ domain: "egress", action: "authenticated_send", qualifier: ["postmark-api"] }],
  requires: [
    {
      role: "postmark-api",
      issuer: "postmark",
      shape: "bearer",
      destination_hosts: ["api.postmarkapp.com"],
      // Send only: a server token can also change the server's settings and webhooks, so the binding is held to /email.
      destination_path_prefix: "/email",
    },
  ],
  surfaces: {
    console: null,
    runtime_api: null,
    background_logic: {
      runtime_tier: "wasm",
      functions: [
        {
          name: "send_email",
          runtime: "bun",
          tier: "sandbox",
          entry_point: "src/background.ts",
          description: "Sends one transactional email through Postmark with the server token the platform binds to the postmark-api role.",
        },
      ],
    },
  },
  attribution: {
    built_by: "Kilimanjaro",
    function_category: "notification-messaging",
  },
  listing: {
    tagline: "High-deliverability transactional email, workflow-triggered.",
    documentation_url: "https://github.com/k9o-community/k9o-postmark/docs/",
    summary: "Postmark transactional email — high-deliverability, workflow-triggered.",
    description: [
      "**Send transactional email through Postmark.**",
      "",
      "- **Server-token auth**",
      "",
      "Sibling to k9o-resend + k9o-aws-ses + k9o-mailgun in the email-delivery cluster.",
    ].join("\n"),

    categories_secondary: ["email", "notifications", "developer-tools"],
    keywords: ["postmark", "email", "transactional", "deliverability", "smtp"],
  },
};

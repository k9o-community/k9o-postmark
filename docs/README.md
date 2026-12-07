# Postmark

Sends transactional email through the Postmark API.

## Contents

1. [Quick start](#1-quick-start)
2. [What it does and does not do](#2-what-it-does-and-does-not-do)
3. [Requirements](#3-requirements)
4. [Install and configure](#4-install-and-configure)
5. [Troubleshooting](#5-troubleshooting)
6. [What it stores and where it sends data](#6-what-it-stores-and-where-it-sends-data)
7. [Limits](#7-limits)
8. [Placeholders](#8-placeholders)
9. [Where to go next](#9-where-to-go-next)

## 1. Quick start

Install the extension and bind its credential ([Install and configure](#4-install-and-configure)), then call it from server code.

Illustrative: shows the shape of the call. Replace the placeholders for your project.

```ts
import { createClient } from "@k9o/core";

const k9o = createClient({
  baseUrl: "<gateway-url>",
  apiKey: process.env.K9O_API_KEY,
  orgSlug: "<org-slug>",
  projectSlug: "<project-slug>",
});

const result = await k9o.extensions.get("postmark").functions.sendEmail({
  From: "<sender-address>",
  To: "<recipient-address>",
  Subject: "Hello",
  HtmlBody: "<p>Sent through Postmark.</p>",
});
console.log(result);
```

Backend functions are called with the server SDK only. Values in angle brackets are listed in [Placeholders](#8-placeholders).

Each function has a Platform SDK sample (`.ts`) and a curl sample (`.sh`) in [snippets/illustrative/](snippets/illustrative/).

## 2. What it does and does not do

The extension builds a `POST /email` request and sends it through the platform's authenticated-send route. The platform places your server token in the `X-Postmark-Server-Token` header itself. The extension never holds, names or sees the token.

| Function | What it does |
|---|---|
| `send_email` | Sends one transactional email through Postmark. |

Input fields use Postmark's own names: `To`, `Subject`, `HtmlBody`, and optionally `From`, `ReplyTo` and `MessageStream`. `From` defaults to `noreply@notifications.kilimanjaro.dev` and `MessageStream` to `outbound`; set `From` to your own sender. The result carries `MessageID`, `SubmittedAt`, `To`, `ErrorCode` and `Message`.

It does not:

- Send a plain-text body, attachments or templates.
- Change server settings or webhooks.
- Receive bounce or delivery events.

## 3. Requirements

- A credential role named `postmark-api` (shape `bearer`), bound to a Postmark server token.
- The host `api.postmarkapp.com`. The binding is limited to the path prefix `/email`, because a server token can also change server settings and webhooks.
- A Postmark sender signature or verified domain.

## 4. Install and configure

1. Install the extension in your project.
2. Bind the `postmark-api` role to your Postmark server token.

Settings: none.

Permissions: `egress authenticated_send` on the `postmark-api` role only.

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `POSTMARK_INTERNAL_ERROR` with a `status` | Postmark answered with an error status or a body that is not JSON. | Read the status and body; check the server token and the sender signature. |
| `POSTMARK_CREDENTIAL_BROKER_UNAVAILABLE` | The platform's authenticated send did not complete, and no Postmark response was received. The error details carry `platformStatus` and `platformCode`. | Check that the role is bound and that the request's host and path are inside the binding. |

## 6. What it stores and where it sends data

The extension declares no tables.

It sends the message fields to `api.postmarkapp.com`, the one vendor host it calls.

## 7. Limits

- One message per call.
- Rate and size limits are those of your Postmark account.

## 8. Placeholders

| Placeholder | Stands for | Where to find it |
|---|---|---|
| <gateway-url> | Base URL of your platform API, scheme and host only | From the operator of your deployment |
| <org-slug> | Your organization's slug | Your organization settings |
| <project-slug> | The project the extension is installed in | Your project settings |
| <sender-address> | A sender signature or an address on a verified domain | Postmark, sender signatures |
| <recipient-address> | The address to send to | Your application |
| `$K9O_BASE_URL` | Base URL of your platform API (curl samples) | From the operator of your deployment |
| `$K9O_PROJECT` | The slug of your project (curl samples) | Your project settings |
| `$K9O_API_KEY` | Your project API key, read from the environment | Your project settings |

## 9. Where to go next

- [Extension manifest](../manifest.ts): the functions, permissions and credential roles.
- [License](../LICENSE)

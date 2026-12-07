/**
 * The packaged sandbox function for postmark: one invoke server serving `send_email`.
 * `bun run build:function` bundles it to dist/function/background.js. The plugin token rides each frame, so each call builds
 * its own sender; the registry client is built from an inert boot context and does no I/O. The credential is bound to the
 * `postmark-api` role by the platform; this code never holds it.
 */
import { createExtensionClient, dispatchContextFromFrame, startInvokeServer } from "@k9o/extension-runtime";
import { sendEmail, POSTMARK_API_ORIGIN } from "./outbound.ts";
import { createRouteSender } from "./route-sender.ts";

const EXTENSION_SLUG = "postmark";

const registry = createExtensionClient({
  context: { pluginToken: "boot-inert", baseUrl: "http://127.0.0.1:0", projectId: "boot", projectSlug: "boot" },
});

registry.functions.handle("send_email", async (req) => {
  const ctx = dispatchContextFromFrame(req.context).client;
  const sender = createRouteSender(
    { baseUrl: ctx.baseUrl, projectSlug: ctx.projectSlug, extensionSlug: ctx.extensionSlug ?? EXTENSION_SLUG, pluginToken: ctx.pluginToken },
    POSTMARK_API_ORIGIN,
  );
  return sendEmail(req.payload as never, sender);
});

startInvokeServer(registry.functions, { bff: registry.bff, hooks: registry.hooks });

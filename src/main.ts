/**
 * k9o-postmark — core connector logic.
 *
 * Install is not handled here. No extension holds a
 * vendor credential at install, at rest or at use. The Postmark server token
 * is bound by the platform and attached to outbound calls inside the platform
 * boundary; that authenticated-send verb is not extension-callable yet, so
 * install refuses and sendEmail (src/outbound.ts) refuses for the same reason.
 */

import { ExtensionError, PostmarkErrorCode } from "./error.ts";

/** Why every credential-handling entry point refuses. */
export const RETIRED_MESSAGE =
  "Postmark install is retired until the platform's credential service is available. An extension may not hold a vendor server token, so the token is bound and attached by the platform, which does not offer authenticated send to extensions yet (ruling 2026-10-10).";

// Outbound operation (behind the authenticated-send seam; refuses by default).
export {
  sendEmail,
  refusingSender,
  POSTMARK_API_ROLE,
  POSTMARK_API_ORIGIN,
  DEFAULT_FROM,
  DEFAULT_MESSAGE_STREAM,
  type SendEmailOptions,
  type EmailResult,
  type AuthenticatedSender,
  type SenderRequest,
  type SenderResponse,
} from "./outbound.ts";

/** Retired: refuses. See RETIRED_MESSAGE. */
export async function install(..._args: unknown[]): Promise<never> {
  throw new ExtensionError(PostmarkErrorCode.CREDENTIAL_BROKER_UNAVAILABLE, RETIRED_MESSAGE);
}

/** Retired: nothing is held, so there is nothing to clear. */
export function uninstall(): void {}

export { createRouteSender, type RouteSenderContext } from "./route-sender.ts";

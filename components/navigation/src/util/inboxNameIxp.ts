import ExperimentationService from "@rbx/experimentation";
import type { InboxNameRead } from "./navCapabilities";

export const INBOX_LAYER_NAME = "User.Communication.Inbox";
const RENAME_MESSAGES_TO_INBOX_PARAMETER = "FFlagRenameMessagesToInbox";

let inboxNameRead: Promise<InboxNameRead> | undefined;
let hasLoggedExposure = false;

// The SDK doesn't cache values, so the page makes one IXP request and shares it. Any failure is
// control.
export const readInboxName = (): Promise<InboxNameRead> => {
  inboxNameRead ??= ExperimentationService.getAllValuesForLayer(INBOX_LAYER_NAME).then(
    (values): InboxNameRead => ({
      ok: true,
      isInboxName: values[RENAME_MESSAGES_TO_INBOX_PARAMETER] === true,
    }),
    (): InboxNameRead => ({ ok: false }),
  );
  return inboxNameRead;
};

// logLayerExposure sends the enrollment that the values call registered, so it needs a successful
// read, and it no-ops for unassigned units. It sends an event, not another IXP request.
export const logInboxNameExposure = async (): Promise<void> => {
  const read = await readInboxName();
  if (!read.ok || hasLoggedExposure) {
    return;
  }
  hasLoggedExposure = true;
  try {
    ExperimentationService.logLayerExposure(INBOX_LAYER_NAME);
  } catch {
    // Exposure is best effort; the menu keeps the arm it read.
  }
};

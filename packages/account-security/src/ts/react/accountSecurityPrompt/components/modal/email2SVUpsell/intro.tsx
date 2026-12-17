import React, { useState } from "react";
import { window } from "@rbx/core-lib/browser";
import { DialogBody, ProgressCircle } from "@rbx/foundation-ui";
import * as PromptAssignments from "../../../../../common/request/types/promptAssignments";
import {
  AccountSecurityDialogFooter,
  FooterButtonConfig,
} from "../../../../common/accountSecurityDialogFooter";

import {
  AccountSecurityDialogHeader,
  HeaderButtonType,
} from "../../../../common/accountSecurityDialogHeader";
import {
  ACCOUNT_SETTINGS_SECURITY_PATH,
  EMAIL_HIGHLIGHT_REDIRECT_URL_SIGNIFIER,
  LOG_PREFIX,
} from "../../../app.config";
import { ModalFragmentProps } from "../../../constants/types";
import useAccountSecurityPromptContext from "../../../hooks/useAccountSecurityPromptContext";

/**
 * The start of the account restore policy upsell modal flow.
 */
const ModalEmail2SVUpsell: React.FC<ModalFragmentProps> = ({ closeModal }: ModalFragmentProps) => {
  const {
    state: { resources, requestService, promptAssignment },
  } = useAccountSecurityPromptContext();

  /*
   * Component State
   */
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestInFlight, setRequestInFlight] = useState<boolean>(false);

  /*
   * Event Handlers
   */

  const dismissTemporary = async () => {
    // Once the user decides to continue to authenticator setup we dismiss the prompt.
    // If the user actually sets it up they won't get it again at all.
    const result = await requestService.promptAssignments.updateForCurrentUser(
      PromptAssignments.UpdateAction.DISMISS_PROMPT,
      promptAssignment.promptType,
    );
    if (result.isError) {
      // eslint-disable-next-line no-console
      console.warn(
        LOG_PREFIX,
        "Dismissing Account Restores Policy Upsell prompt failed with error",
        result.error && PromptAssignments.PromptAssignmentsError[result.error],
      );
    }
  };

  const closeModalAndDismissTemporary = async () => {
    closeModal();
    await dismissTemporary();
  };

  const continueToEmail2SVSetup = async () => {
    setRequestError(null);
    setRequestInFlight(true);

    await dismissTemporary();

    // The `_self` target opens the redirect URL in the current page.
    window?.open(ACCOUNT_SETTINGS_SECURITY_PATH + EMAIL_HIGHLIGHT_REDIRECT_URL_SIGNIFIER, "_self");
  };

  /*
   * Render Properties
   */

  const positiveButton: FooterButtonConfig = {
    // Show a spinner as the button content when a request is in flight.
    content: requestInFlight ? (
      <ProgressCircle
        variant="Indeterminate"
        size="Small"
        ariaLabel={resources.Action.SetUpEmail2SV}
      />
    ) : (
      resources.Action.SetUpEmail2SV
    ),
    label: resources.Action.SetUpEmail2SV,
    enabled: !requestInFlight,
    action: continueToEmail2SVSetup,
  };

  /*
   * Component Markup
   */

  return (
    <React.Fragment>
      <AccountSecurityDialogHeader
        headerText={resources.Header.Email2SVUpsell}
        buttonType={HeaderButtonType.CLOSE}
        buttonAction={closeModalAndDismissTemporary}
        buttonEnabled
        headerInfo={null}
      />
      <DialogBody>
        <div className="modal-lock-icon" />

        <p className="modal-margin-bottom-sm">
          {resources.Description.Email2SVUpsellMessageBody(ACCOUNT_SETTINGS_SECURITY_PATH)}
        </p>
        <p className="text-caption-small content-system-alert xsmall">{requestError}</p>
      </DialogBody>
      <AccountSecurityDialogFooter positiveButton={positiveButton} negativeButton={null} />
    </React.Fragment>
  );
};

export default ModalEmail2SVUpsell;

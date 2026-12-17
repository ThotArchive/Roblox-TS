import React from "react";
import { DialogBody } from "@rbx/foundation-ui";
import AccountSecurityDialog from "../../../common/accountSecurityDialog";
import InlineChallenge from "../../../common/inlineChallenge";
import InlineChallengeBody from "../../../common/inlineChallengeBody";
import { InlineChallengeFooter } from "../../../common/inlineChallengeFooter";
import {
  FooterButtonConfig,
  AccountSecurityDialogFooter,
} from "../../../common/accountSecurityDialogFooter";
import {
  AccountSecurityDialogHeader,
  HeaderButtonType,
} from "../../../common/accountSecurityDialogHeader";
import { ACCOUNT_SETTINGS_SECURITY_PATH } from "../app.config";
import useCloseModal from "../hooks/useCloseModal";
import useForceActionRedirectContext from "../hooks/useForceActionRedirectContext";

export const buttonAction = (redirectURLSignifier: string, closeModal: () => void) => {
  // blocksession is a unique case where we currently don't have a redirect- the modal is purely informative.
  // In the future we may want to redirect to the support page.
  if (redirectURLSignifier === "blocksession") {
    closeModal();
  } else {
    const accountSettingsUrl = ACCOUNT_SETTINGS_SECURITY_PATH + redirectURLSignifier;
    // Checks if page is loaded in an iframe.
    if (window.top && window.top !== window.self) {
      // For Barista we want to load the account settings URL in the topmost frame.
      window.top.location.href = accountSettingsUrl;
    } else {
      // The `_self` target opens the redirect URL in the current page.
      window.open(accountSettingsUrl, "_self");
    }
  }
};

/**
 * A container element for the Force Action modal UI.
 */
const ForceActionRedirect: React.FC = () => {
  const {
    state: { renderInline, redirectURLSignifier, resources, isModalVisible },
  } = useForceActionRedirectContext();

  /*
   * Event Handlers
   */

  const closeModal = useCloseModal();

  /*
   * Render Properties
   */

  const positiveButton: FooterButtonConfig = {
    content: resources.Action,
    label: resources.Action,
    enabled: true,
    action: () => buttonAction(redirectURLSignifier, closeModal),
  };

  /*
   * Rendering Helpers
   */

  const getPageContent = () => {
    const BodyElement = renderInline ? InlineChallengeBody : DialogBody;
    const FooterElement = renderInline ? InlineChallengeFooter : AccountSecurityDialogFooter;
    const lockIconClassName = renderInline
      ? "inline-challenge-protection-shield-icon"
      : "modal-protection-shield-icon";

    return (
      <React.Fragment>
        <BodyElement>
          <div className={lockIconClassName} />
          <p
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{
              __html: resources.Body,
            }}
          />
        </BodyElement>
        <FooterElement positiveButton={positiveButton} negativeButton={null} />
      </React.Fragment>
    );
  };

  /*
   * Component Markup
   */

  return renderInline ? (
    <InlineChallenge titleText={resources.Header}>{getPageContent()}</InlineChallenge>
  ) : (
    <AccountSecurityDialog open={isModalVisible} onClose={closeModal}>
      <AccountSecurityDialogHeader
        headerText={resources.Header}
        buttonType={HeaderButtonType.CLOSE}
        buttonAction={closeModal}
        buttonEnabled
        headerInfo={null}
      />
      {getPageContent()}
    </AccountSecurityDialog>
  );
};

export default ForceActionRedirect;

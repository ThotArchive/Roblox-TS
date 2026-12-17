import React, { useState } from "react";
import { DialogBody } from "@rbx/foundation-ui";
import * as TwoStepVerification from "../../../../common/request/types/twoStepVerification";
import InlineChallengeBody from "../../../common/inlineChallengeBody";
import AccountSecurityInput from "../../../common/accountSecurityInput";
import { validateTrue } from "../../../common/inputValidation";
import RememberDeviceCheckBox from "../components/rememberDeviceCheckBox";
import VerificationFooter, { VerificationFooterButton } from "../components/verificationFooter";
import ResendCodeButton from "../components/resendCodeButton";
import SupportHelp from "../components/supportHelp";
import { REGEX_CODE } from "../constants/patterns";
import {
  mapTwoStepVerificationErrorToChallengeErrorCode,
  mapTwoStepVerificationErrorToResource,
} from "../constants/resources";
import { useActiveMediaType } from "../hooks/useActiveMediaType";
import useTwoStepVerificationContext from "../hooks/useTwoStepVerificationContext";
import { TwoStepVerificationActionType } from "../store/action";
import { useDelayedVerificationBodyText } from "../delay/text";

type Props = {
  userEmailCopy: string;
  requestInFlight: boolean;
  setRequestInFlight: React.Dispatch<React.SetStateAction<boolean>>;
  // eslint-disable-next-line react/require-default-props
  children?: React.ReactNode;
};

/**
 * A container element for the email code input UI.
 */
const EmailInput: React.FC<Props> = ({
  requestInFlight,
  setRequestInFlight,
  userEmailCopy,
  children,
}: Props) => {
  const {
    state: {
      userId,
      challengeId,
      actionType,
      renderInline,
      shouldShowRememberDeviceCheckbox,
      resources,
      metadata,
      eventService,
      metricsService,
      requestService,
    },
    dispatch,
  } = useTwoStepVerificationContext();
  const activeMediaType = useActiveMediaType();

  /*
   * Component State
   */

  const [code, setCode] = useState<string>("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [rememberDevice, setRememberDevice] = useState<boolean>(false);

  /*
   * Event Handlers
   */

  const clearRequestError = () => setRequestError(null);

  const verifyCode = async () => {
    setRequestInFlight(true);
    setRequestError(null);

    eventService.sendCodeSubmittedEvent(activeMediaType, actionType);

    const result = await requestService.twoStepVerification.verifyEmailCode(userId, {
      challengeId,
      actionType,
      code,
    });
    if (result.isError) {
      eventService.sendCodeVerificationFailedEvent(
        activeMediaType,
        actionType,
        TwoStepVerification.TwoStepVerificationError[
          result.error || TwoStepVerification.TwoStepVerificationError.UNKNOWN
        ],
      );
      if (
        result.error === TwoStepVerification.TwoStepVerificationError.INVALID_USER_ID ||
        result.error === TwoStepVerification.TwoStepVerificationError.INVALID_CHALLENGE_ID
      ) {
        dispatch({
          type: TwoStepVerificationActionType.SET_CHALLENGE_INVALIDATED,
          errorCode: mapTwoStepVerificationErrorToChallengeErrorCode(result.error),
        });
        return;
      }

      setRequestInFlight(false);
      setRequestError(mapTwoStepVerificationErrorToResource(resources, result.error));
      return;
    }

    eventService.sendCodeVerifiedEvent(activeMediaType, actionType);
    metricsService.fireVerifiedEvent(activeMediaType);

    dispatch({
      type: TwoStepVerificationActionType.SET_CHALLENGE_COMPLETED,
      onChallengeCompletedData: {
        verificationToken: result.value.verificationToken,
        rememberDevice,
      },
    });
  };

  /*
   * Render Properties
   */

  const codeValid = codeError === null && code.length === metadata?.emailCodeLength;

  const positiveButton: VerificationFooterButton = {
    label: resources.Action.Verify,
    enabled: !requestInFlight && codeValid,
    loading: requestInFlight,
    action: verifyCode,
  };

  const BodyElement = renderInline ? InlineChallengeBody : DialogBody;
  const lockIconClassName = renderInline
    ? "inline-challenge-protection-shield-icon"
    : "modal-protection-shield-icon";
  const marginBottomClassName = renderInline
    ? "inline-challenge-margin-bottom"
    : "modal-margin-bottom";
  const marginBottomXLargeClassName = renderInline
    ? "inline-challenge-margin-bottom-xlarge"
    : "modal-margin-bottom-xlarge";

  /*
   * Component Markup
   */

  const maybeDelayedText = useDelayedVerificationBodyText(metadata?.isDelayedUiEnabled ?? false);

  return (
    metadata && (
      <React.Fragment>
        <BodyElement>
          <div className={lockIconClassName} />
          <p className={marginBottomXLargeClassName}>
            {userEmailCopy}
            <br />
            <br />
            {maybeDelayedText ?? ""}
          </p>

          <AccountSecurityInput
            id="two-step-verification-code-input"
            inputType="text"
            disabled={requestInFlight}
            value={code}
            setValue={setCode}
            error={requestError || codeError}
            setError={setCodeError}
            validate={validateTrue}
            canSubmit={codeValid}
            handleSubmit={verifyCode}
            onChange={clearRequestError}
            // Optional parameters:
            inputMode="numeric"
            autoComplete="off"
            placeholder={resources.Label.CodeInputPlaceholderText(metadata.emailCodeLength)}
            maxLength={metadata.emailCodeLength}
            validCharactersRegEx={REGEX_CODE}
            concealInput
            autoFocus
          />

          {shouldShowRememberDeviceCheckbox && (
            <RememberDeviceCheckBox
              disabled={requestInFlight}
              rememberDevice={rememberDevice}
              setRememberDevice={setRememberDevice}
              className={marginBottomXLargeClassName}
            />
          )}

          <ResendCodeButton
            disabled={requestInFlight}
            setCodeError={setCodeError}
            mediaType={activeMediaType}
          />
        </BodyElement>
        <VerificationFooter positiveButton={positiveButton}>
          {children}
          <SupportHelp className={marginBottomClassName} />
          <p className="text-caption-small content-default">
            {resources.Description.SecurityWarningShort}
          </p>
        </VerificationFooter>
      </React.Fragment>
    )
  );
};

export default EmailInput;

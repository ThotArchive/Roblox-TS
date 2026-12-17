import { useEffect, useRef, useState } from "react";
import { window } from "@rbx/core-lib/browser";
import { useTranslations } from "@rbx/www-common/i18n";
import { useCurrentUser } from "@rbx/www-common/user";
import {
  TLoggedInUsers,
  TRenderBaseConfirmationModal,
} from "@rbx/authentication-common/types/accountSwitcherTypes";
import EVENT_CONSTANTS from "@rbx/authentication-common/constants/eventsConstants";
import { showUncheckedBadge } from "@rbx/identity-badges";
import {
  commonUiTranslationKeys,
  confirmationModalOrigins,
  errorCasePlaceholderStrings,
  modalContainerId,
} from "../constants/accountSwitcherConstants";
import { parseLoggedInUsers } from "../utils/accountSwitcherUtils";
import { switchToAccount, type SwitchFailure } from "../utils/accountSwitcherUsers";
import AccountSwitcher from "../components/AccountSwitcher";
import { AccountSwitchSignInDialog } from "../components/AccountSwitcherSignInDialog";
import AccountSwitcherSheet from "../components/AccountSwitcherSheet";
import {
  AccountSwitcherAvatarContext,
  type AccountSwitcherAvatarHeadshot,
} from "../components/AccountSwitcherAvatar";
import {
  sendDismissAccountSwitcherEvent,
  sendAuthButtonClickEvent,
} from "../services/eventService";
import { AccountSwitcherPendingAction } from "../types";

// The confirmation modal renders through the .NET AccountSwitcher bundle global, read at call time
// so this container also loads where window.Roblox doesn't exist (Next.js); there it's a no-op.
const renderBaseConfirmationModal: TRenderBaseConfirmationModal = params => {
  if (window == null) {
    return false;
  }
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- legacy bundle global, absent on Next.js
  const { Roblox } = window as {
    Roblox?: {
      AccountSwitcherService?: { renderBaseConfirmationModal?: TRenderBaseConfirmationModal };
    };
  };
  return Roblox?.AccountSwitcherService?.renderBaseConfirmationModal?.(params) ?? false;
};

export type AccountSwitcherContainerProps = {
  titleText?: string;
  helpText?: string;
  onAccountSwitched: (targetUserId: number) => void;
  handleAddAccount: () => void;
  suppressAddAccountRow?: boolean;
  removeInvalidActiveUser?: boolean;
  isModal?: boolean;
  loggedInUsers?: TLoggedInUsers;
};

const AccountSwitcherContainerContent = ({
  titleText,
  helpText,
  onAccountSwitched,
  handleAddAccount,
  suppressAddAccountRow = false,
  removeInvalidActiveUser = false,
  isModal,
  loggedInUsers,
}: AccountSwitcherContainerProps) => {
  const translate = useTranslations("Authentication.AccountSwitch");
  const translateControls = useTranslations("CommonUI.Controls");
  const [sheetOpen, setSheetOpen] = useState(true);
  const isSwitchInFlightRef = useRef(false);
  const [switchFailure, setSwitchFailure] = useState<SwitchFailure | null>(null);
  const [pending, setPending] = useState<AccountSwitcherPendingAction | null>(null);
  const [users, setUsers] = useState<TLoggedInUsers | null>(null);

  // Only allow showing as modal if user is authenticated
  const shouldShowAsModal = useCurrentUser() != null && isModal;

  const context = shouldShowAsModal
    ? EVENT_CONSTANTS.context.accountSwitcherModal
    : EVENT_CONSTANTS.context.accountSwitcherLogin;

  const eventParams = {
    accountSwitcherComponentVariant: shouldShowAsModal ? "foundation" : undefined,
  } as const;

  const onSwitchAccount = (userId: number) => {
    if (pending != null) {
      return;
    }
    setPending({ type: "switching", userId });

    const switchAccount = async (accountSelectorUserId: number) => {
      if (isSwitchInFlightRef.current) {
        return;
      }
      isSwitchInFlightRef.current = true;
      try {
        const outcome = await switchToAccount(
          { id: accountSelectorUserId },
          { context, eventParams },
        );
        switch (outcome.kind) {
          case "switched":
            onAccountSwitched(accountSelectorUserId);
            break;
          case "signInRequired":
            setSwitchFailure(outcome.failure);
            setPending(null);
            break;
          case "noBlob":
            setPending(null);
            break;
        }
      } catch {
        setPending(null);
      } finally {
        isSwitchInFlightRef.current = false;
      }
    };

    // TODO: useMutation here
    // eslint-disable-next-line @rbx/promises/prefer-query-mutation, no-void
    void switchAccount(userId);
  };

  const onAddAccount = () => {
    if (pending != null) {
      return;
    }
    setPending({ type: "adding" });
    sendAuthButtonClickEvent(context, EVENT_CONSTANTS.btn.addAccount, eventParams);
    handleAddAccount();
  };

  const onSignIn = () => {
    if (pending != null) {
      return;
    }
    setPending({ type: "signing-in" });
    handleAddAccount();
  };

  const onUsersUpdated = (updatedUsers: TLoggedInUsers) => {
    // TODO: check if active user id is different from authenticated user id
    setUsers(updatedUsers);
  };

  useEffect(() => {
    const updateUsers = async () => {
      if (loggedInUsers) {
        onUsersUpdated(loggedInUsers);
      } else {
        // if loggedInUsers was not set, get it now.
        // TODO: handle errors
        let userResponse: TLoggedInUsers;
        try {
          userResponse = await parseLoggedInUsers(removeInvalidActiveUser);
        } catch {
          const switcherModalPopulationFailureParams = {
            containerId: modalContainerId,
            origin: confirmationModalOrigins.UnavailableError,
            localizedTitleText: translate(errorCasePlaceholderStrings.UnavailableHeaderText),
            localizedBodyText: translate(errorCasePlaceholderStrings.NotWorkingTryLaterText),
            localizedPrimaryButtonText: translateControls(commonUiTranslationKeys.ActionOK),
            primaryButtonCallback: () => {
              // no op
            },
          };
          renderBaseConfirmationModal(switcherModalPopulationFailureParams);
          return;
        }
        const { activeUser, usersAvailableForSwitching, isAccountLimitReached, loggedOutUser } =
          userResponse;

        // TODO: check if active user id is different from authenticated user id
        onUsersUpdated({
          activeUser,
          usersAvailableForSwitching,
          isAccountLimitReached,
          loggedOutUser,
        });
      }
    };
    // TODO: handle errors
    // eslint-disable-next-line no-void
    void updateUsers().catch();
  }, [loggedInUsers, removeInvalidActiveUser]);

  const onClose = () => {
    setSheetOpen(false);
    sendDismissAccountSwitcherEvent(eventParams);
  };

  if (switchFailure != null) {
    return (
      <AccountSwitchSignInDialog
        failure={switchFailure}
        onClose={() => {
          setSwitchFailure(null);
          // The previous error dialog replaced this switcher in the same container,
          // so dismissing it left the page underneath. Keep that for the header modal.
          if (shouldShowAsModal) {
            setSheetOpen(false);
          }
        }}
        onSignIn={handleAddAccount}
      />
    );
  }

  if (shouldShowAsModal) {
    return (
      <AccountSwitcherSheet
        open={sheetOpen && users != null}
        loggedInUsers={users ?? { isAccountLimitReached: false, usersAvailableForSwitching: [] }}
        currentUserHasUncheckedBadge={showUncheckedBadge()}
        pending={pending}
        hideAddAccount={suppressAddAccountRow}
        onSwitchAccount={onSwitchAccount}
        onAddAccount={onAddAccount}
        onSignIn={onSignIn}
        onOpenChange={open => {
          if (!open) {
            onClose();
          }
        }}
      />
    );
  }

  return (
    <div className="account-switcher-container">
      {users?.usersAvailableForSwitching != null && users.usersAvailableForSwitching.length > 0 && (
        <AccountSwitcher
          users={users.usersAvailableForSwitching}
          pending={pending}
          titleText={titleText}
          helpText={helpText}
          suppressAddAccountRow={suppressAddAccountRow}
          onSwitchAccount={onSwitchAccount}
          onAddAccount={onAddAccount}
        />
      )}
    </div>
  );
};

export default function AccountSwitcherContainer({
  AvatarHeadshot,
  ...props
}: AccountSwitcherContainerProps & {
  AvatarHeadshot: AccountSwitcherAvatarHeadshot;
}) {
  return (
    <AccountSwitcherAvatarContext.Provider value={AvatarHeadshot}>
      <AccountSwitcherContainerContent {...props} />
    </AccountSwitcherAvatarContext.Provider>
  );
}

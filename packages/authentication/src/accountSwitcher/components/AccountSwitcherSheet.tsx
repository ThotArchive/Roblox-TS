import { ReactNode, useEffect, useRef } from "react";
import { SheetBody, SheetContent, SheetRoot, SheetTitle, SheetTrigger } from "@rbx/foundation-ui";
import { useTranslations } from "@rbx/www-common/i18n";
import { TLoggedInUsers } from "@rbx/authentication-common/types/accountSwitcherTypes";
import { sendShowAccountSwitcherShownEvent } from "../services/eventService";
import {
  accountSwitcherStrings,
  commonUiTranslationKeys,
} from "../constants/accountSwitcherConstants";
import { AccountSwitcherPendingAction } from "../types";
import AccountSwitcherList from "./AccountSwitcherList";
import AddAccountButton from "./AddAccountButton";

export type AccountSwitcherSheetProps = {
  readonly open: boolean;
  readonly loggedInUsers: TLoggedInUsers;
  readonly currentUserHasUncheckedBadge: boolean;
  readonly pending: AccountSwitcherPendingAction | null;
  readonly hideAddAccount?: boolean;
  readonly children?: ReactNode;
  readonly onSwitchAccount: (userId: number) => void;
  readonly onAddAccount: () => void;
  readonly onSignIn: () => void;
  readonly onOpenChange: (open: boolean) => void;
};

export default function AccountSwitcherSheet({
  open,
  loggedInUsers,
  currentUserHasUncheckedBadge,
  pending,
  hideAddAccount = false,
  children,
  onSwitchAccount,
  onAddAccount,
  onSignIn,
  onOpenChange,
}: AccountSwitcherSheetProps) {
  const {
    isAccountLimitReached,
    usersAvailableForSwitching: users,
    activeUser: currentUser,
  } = loggedInUsers ?? {};
  const translate = useTranslations("Authentication.AccountSwitch");
  const translateControls = useTranslations("CommonUI.Controls");

  const hasLogged = useRef(false);
  useEffect(() => {
    if (!open) {
      hasLogged.current = false;
    } else if (!hasLogged.current) {
      const userIds = users.map(({ id }) => id).join(",");
      sendShowAccountSwitcherShownEvent(userIds, {
        accountSwitcherComponentVariant: "foundation",
        hasActiveAccount: currentUser != null ? 1 : 0,
        switchableAccountCount: users.length,
      });
      hasLogged.current = true;
    }
  }, [open, currentUser, users]);

  return (
    <SheetRoot open={open} onOpenChange={onOpenChange}>
      {children == null ? null : <SheetTrigger>{children}</SheetTrigger>}
      <SheetContent
        centerSheetSize="Medium"
        closeLabel={translateControls(commonUiTranslationKeys.ActionClose)}
      >
        <SheetTitle>
          {translate(accountSwitcherStrings.HeadingSwitchAccountSentenceCase)}
        </SheetTitle>
        <SheetBody hasPaddingX={false}>
          {isAccountLimitReached && (
            <p
              className="text-body-medium content-default padding-x-xlarge padding-y-medium margin-none"
              data-testid="account-switcher-account-limit"
            >
              {translate(accountSwitcherStrings.DescriptionAccountLimit)}
            </p>
          )}
          <AccountSwitcherList
            loggedInUsers={loggedInUsers}
            currentUserHasUncheckedBadge={currentUserHasUncheckedBadge}
            pending={pending}
            onSwitchAccount={onSwitchAccount}
            onSignIn={onSignIn}
          />
        </SheetBody>
        {!isAccountLimitReached && !hideAddAccount && (
          <div className="flex flex-col padding-xlarge">
            <AddAccountButton onClick={onAddAccount} pending={pending} />
          </div>
        )}
      </SheetContent>
    </SheetRoot>
  );
}

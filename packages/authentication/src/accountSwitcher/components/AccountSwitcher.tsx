import type { TUserData } from "@rbx/authentication-common/types/userTypes";
import type { AccountSwitcherPendingAction } from "../types";
import AccountSwitcherList from "./AccountSwitcherList";
import AddAccountButton from "./AddAccountButton";

export type AccountSwitcherProps = {
  users: TUserData[];
  pending: AccountSwitcherPendingAction | null;
  titleText?: string;
  helpText?: string;
  suppressAddAccountRow?: boolean;
  onSwitchAccount: (userId: number) => void;
  onAddAccount: () => void;
};

export default function AccountSwitcher({
  users,
  pending,
  titleText,
  helpText,
  suppressAddAccountRow = false,
  onSwitchAccount,
  onAddAccount,
}: AccountSwitcherProps) {
  return (
    <div className="account-switcher-section bg-surface-100 radius-large stroke-standard stroke-muted flex flex-col">
      {titleText && (
        <h1 className="text-heading-small content-emphasis margin-none text-align-x-start padding-x-xlarge padding-top-xlarge padding-bottom-none">
          {titleText}
        </h1>
      )}
      {helpText && (
        <h2 className="text-body-medium content-default margin-none text-align-x-start padding-x-xlarge padding-bottom-small">
          {helpText}
        </h2>
      )}
      <AccountSwitcherList
        loggedInUsers={{
          isAccountLimitReached: false,
          usersAvailableForSwitching: users,
        }}
        currentUserHasUncheckedBadge={false}
        pending={pending}
        onSwitchAccount={onSwitchAccount}
        onSignIn={onAddAccount}
      />
      {!suppressAddAccountRow && (
        <div className="flex flex-col padding-xlarge">
          <AddAccountButton pending={pending} onClick={onAddAccount} />
        </div>
      )}
    </div>
  );
}

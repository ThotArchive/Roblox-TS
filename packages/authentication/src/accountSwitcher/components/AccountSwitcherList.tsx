import { ComponentProps } from "react";
import { noop } from "@rbx/core-lib";
import { Badge, Icon, List, ListItem, ProgressCircle } from "@rbx/foundation-ui";
import { useTranslations } from "@rbx/www-common/i18n";
import type { TUserData } from "@rbx/authentication-common/types/userTypes";
import type { TLoggedInUsers } from "@rbx/authentication-common/types/accountSwitcherTypes";
import { UncheckedBadge } from "@rbx/identity-badges";
import {
  accountPickerStrings,
  accountSwitcherStrings,
} from "../constants/accountSwitcherConstants";
import { AccountSwitcherAvatar } from "./AccountSwitcherAvatar";
import { AccountSwitcherPendingAction } from "../types";

const AccountListItem = ({
  user,
  ...props
}: { user: TUserData } & Partial<ComponentProps<typeof ListItem>>) => {
  return (
    <ListItem
      {...props}
      key={user.id}
      size="Medium"
      divider="None"
      isContained={false}
      title={user.displayName || user.name}
      metadata={user.name ? `@${user.name}` : ""}
      leading={
        <AccountSwitcherAvatar
          userId={user.id}
          altName=""
          containerClass="!size-1000 grow-0 shrink-0 basis-auto radius-circle clip"
        />
      }
    />
  );
};

export type AccountSwitcherListProps = {
  readonly loggedInUsers: TLoggedInUsers;
  readonly currentUserHasUncheckedBadge: boolean;
  readonly pending: AccountSwitcherPendingAction | null;
  readonly onSwitchAccount: (userId: number) => void;
  readonly onSignIn: () => void;
};

export default function AccountSwitcherList({
  loggedInUsers,
  currentUserHasUncheckedBadge,
  pending,
  onSwitchAccount,
  onSignIn,
}: AccountSwitcherListProps) {
  const {
    usersAvailableForSwitching: users,
    activeUser: currentUser,
    loggedOutUser,
  } = loggedInUsers;
  const translate = useTranslations("Authentication.AccountSwitch");
  const translatePicker = useTranslations("Authentication.AccountPicker");

  // TODO: show verified badges for accounts?
  return (
    <List>
      {currentUser && (
        <AccountListItem
          key={currentUser.id}
          user={currentUser}
          trailing={
            <div className="flex items-center gap-xsmall">
              {currentUserHasUncheckedBadge ? <UncheckedBadge /> : null}
              <Icon className="content-emphasis" name="icon-filled-circle-check" size="Large" />
            </div>
          }
          onSelect={noop}
          aria-current="true"
        />
      )}
      {users
        .filter(user => user.id !== currentUser?.id && user.id !== loggedOutUser?.id)
        .map(user => (
          <AccountListItem
            key={user.id}
            user={user}
            trailing={
              pending?.type === "switching" && pending.userId === user.id ? (
                <ProgressCircle
                  ariaLabel={translate(
                    accountSwitcherStrings.HeadingSwitchAccountSentenceCase, // TOOD: use a better translation here
                  )}
                  size="Small"
                  variant="Indeterminate"
                />
              ) : undefined
            }
            onSelect={
              pending == null
                ? () => {
                    onSwitchAccount(user.id);
                  }
                : noop
            }
          />
        ))}
      {loggedOutUser && loggedOutUser.id !== currentUser?.id && (
        <AccountListItem
          user={loggedOutUser}
          trailing={
            <Badge
              label={translatePicker(accountPickerStrings.LabelSignedOut)}
              variant="Neutral"
              shape="Box"
            />
          }
          onSelect={pending == null ? onSignIn : noop}
        />
      )}
    </List>
  );
}

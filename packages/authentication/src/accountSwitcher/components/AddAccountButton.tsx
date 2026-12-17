import { Button } from "@rbx/foundation-ui";
import { useTranslations } from "@rbx/www-common/i18n";
import { accountSwitcherStrings } from "../constants/accountSwitcherConstants";
import { AccountSwitcherPendingAction } from "../types";

export type AddAccountButtonProps = {
  readonly pending: AccountSwitcherPendingAction | null;
  readonly onClick: () => void;
};

export default function AddAccountButton({ pending, onClick }: AddAccountButtonProps) {
  const translate = useTranslations("Authentication.AccountSwitch");
  return (
    <Button
      size="Medium"
      variant="Standard"
      className="width-full"
      isDisabled={pending != null}
      isLoading={pending?.type === "adding"}
      onClick={onClick}
    >
      {translate(accountSwitcherStrings.ActionAddAnAccount)}
    </Button>
  );
}

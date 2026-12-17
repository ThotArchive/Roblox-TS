import React from "react";
import { Dialog, DialogContent, DialogTitle } from "@rbx/foundation-ui";
import "../../../css/common/accountSecurityDialog.css";
import "../../../css/common/accountSecurityText.css";

type Props = {
  open: boolean;
  onClose: () => unknown;
  /** Escape closes the dialog unless disabled. */
  isKeyboardDismissible?: boolean;
  /** A backdrop click closes the dialog only when enabled. */
  isBackdropDismissible?: boolean;
  /** Screen-reader title for dialogs without a `AccountSecurityDialogHeader`. */
  hiddenTitle?: string;
  className?: string;
  children: React.ReactNode;
};

const preventDefault = (event: Event) => event.preventDefault();

/**
 * Foundation replacement for the react-style-guide `Modal` used by challenges and the prompt, matching its
 * `backdrop="static"` behavior unless `isBackdropDismissible` is set. Pair with `AccountSecurityDialogHeader` and `AccountSecurityDialogFooter`.
 */
const AccountSecurityDialog: React.FC<Props> = ({
  open,
  onClose,
  isKeyboardDismissible = true,
  isBackdropDismissible = false,
  hiddenTitle,
  className,
  children,
}: Props) => (
  <Dialog
    open={open}
    onOpenChange={isOpen => {
      if (!isOpen) {
        onClose();
      }
    }}
    size="Medium"
    isModal
    hasMarginTop={false}
    hasMarginBottom={false}
    hasCloseAffordance={false}
    experimentalDisablePointerEventsStylingOnBody
  >
    <DialogContent
      className={`account-security-dialog account-security-text-base${className ? ` ${className}` : ""}`}
      data-testid="account-security-dialog"
      // Radix props forwarded through DialogContent's ...props spread (not in its types).
      {...({
        onPointerDownOutside: isBackdropDismissible ? undefined : preventDefault,
        onInteractOutside: isBackdropDismissible ? undefined : preventDefault,
        onEscapeKeyDown: isKeyboardDismissible ? undefined : preventDefault,
      } as Record<string, unknown>)}
    >
      {hiddenTitle !== undefined && <DialogTitle hidden>{hiddenTitle}</DialogTitle>}
      {children}
    </DialogContent>
  </Dialog>
);

export default AccountSecurityDialog;

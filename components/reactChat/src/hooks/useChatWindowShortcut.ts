import { useEffect, useLayoutEffect, useRef } from "react";
import { window as browserWindow } from "@rbx/core-lib/browser";

const SHORTCUT = { label: "Ctrl + /", keys: "Control+/" } as const;

export type TChatWindowShortcut = typeof SHORTCUT;

// Foundation's Radix dialogs hide the rest of the page instead of setting aria-modal.
const FOUNDATION_DIALOG = '.foundation-web-dialog-overlay [role="dialog"][data-state="open"]';

const hasBlockingDialog = (document: Document) =>
  [
    ...document.querySelectorAll(
      `dialog[open], [aria-modal="true"], ${FOUNDATION_DIALOG}, [data-chat-consent-modal]`,
    ),
  ].some(dialog => !dialog.closest('[hidden], [aria-hidden="true"]'));

export const useChatWindowShortcut = ({
  isEnabled,
  isCollapsed,
  onToggleCollapsed,
}: {
  isEnabled: boolean;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
}) => {
  const shortcut = isEnabled ? SHORTCUT : undefined;
  const windowRef = useRef<HTMLElement>(null);
  const conversationPaneRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLDivElement>(null);
  const pageFocusRef = useRef<HTMLElement | null>(null);
  const moveFocusOnToggleRef = useRef(false);

  useEffect(() => {
    if (!browserWindow || !shortcut) {
      return undefined;
    }
    const targetWindow = browserWindow;
    const { document } = targetWindow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.key !== "/" ||
        event.altKey ||
        !event.ctrlKey ||
        event.metaKey ||
        hasBlockingDialog(document)
      ) {
        return;
      }

      const { activeElement } = document;
      if (isCollapsed) {
        pageFocusRef.current =
          activeElement instanceof targetWindow.HTMLElement &&
          activeElement !== document.body &&
          !launcherRef.current?.contains(activeElement)
            ? activeElement
            : null;
      }
      moveFocusOnToggleRef.current =
        isCollapsed || Boolean(windowRef.current?.contains(activeElement));
      event.preventDefault();
      onToggleCollapsed();
    };

    targetWindow.addEventListener("keydown", handleKeyDown);
    return () => {
      targetWindow.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCollapsed, onToggleCollapsed, shortcut]);

  useLayoutEffect(() => {
    if (!moveFocusOnToggleRef.current) {
      pageFocusRef.current = null;
      return;
    }
    moveFocusOnToggleRef.current = false;
    if (isCollapsed) {
      const previous = pageFocusRef.current;
      pageFocusRef.current = null;
      previous?.focus();
      if (!previous || previous.ownerDocument.activeElement !== previous) {
        launcherRef.current?.focus();
      }
    } else {
      // Restoring a parked conversation can mount its composer on the next commit.
      // MessageInput already takes focus when that conversation is focused.
      const chatWindow = windowRef.current;
      const target =
        conversationPaneRef.current?.querySelector<HTMLElement>(
          "textarea:enabled, input:enabled",
        ) ??
        chatWindow?.querySelector<HTMLElement>("input:enabled") ??
        chatWindow?.querySelector<HTMLElement>("button[aria-keyshortcuts]");
      target?.focus();
    }
  }, [isCollapsed]);

  return { shortcut, windowRef, conversationPaneRef, launcherRef };
};

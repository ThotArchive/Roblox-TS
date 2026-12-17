import React, { useEffect, useState, type CSSProperties, type ReactElement } from "react";
import { Snackbar } from "@rbx/foundation-ui";
import { useTranslations } from "@rbx/www-common/i18n";
import { googleLogoAssetUrl } from "@rbx/authentication/shared/components/GoogleLogo";
import type { SsoProvider } from "@rbx/authentication/shared/types/ssoTypes";
import "../css/_ssoLinkedSnackbar.css";

const displayDurationMs = 5000;
// @rbx/foundation-ui 0.139.1 keeps Snackbar's EXIT_DURATION_MS private. Passing onClose would
// also render a close button, so use the same exit duration when removing the live region.
const foundationSnackbarExitDurationMs = 150;

export default function SsoLinkedSnackbar({
  provider,
}: {
  provider: SsoProvider;
}): ReactElement | null {
  const t = useTranslations("CommonUI.Messages");
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(
      () => setOpen(false),
      displayDurationMs + foundationSnackbarExitDurationMs,
    );
    return () => window.clearTimeout(timer);
  }, []);
  if (!open) return null;
  const providerName = provider === "google" ? "Google" : "Apple";
  return (
    // The CSS variable lives on a wrapper, not on Snackbar's `style`: Foundation spreads its own
    // props after computing the floating position, so a `style` prop replaces that positioning and
    // strands the toast at the top of the viewport. Custom properties inherit, so the icon inside
    // still resolves the asset.
    <div
      className="sso-linked-snackbar-wrapper"
      style={
        // Google branding requires the full-color mark, but Foundation only ships a monochrome
        // glyph. The component-local CSS paints this asset over the Snackbar icon.
        provider === "google"
          ? ({ "--sso-linked-google-logo": `url(${googleLogoAssetUrl})` } as CSSProperties)
          : undefined
      }
    >
      <Snackbar
        className="sso-linked-snackbar"
        title={t("Message.SsoProviderLinked", { provider: providerName })}
        icon={provider === "google" ? "icon-filled-google" : "icon-filled-apple"}
        aria-atomic="true"
        shouldAutoDismiss
        autoDismissDurationMs={displayDurationMs}
      />
    </div>
  );
}

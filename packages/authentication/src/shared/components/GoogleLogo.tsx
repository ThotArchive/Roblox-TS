import React from "react";
import { assetUrl } from "@rbx/www-common/asset";
import googleLogo from "../../images/sso/google-logo.svg";

// Google's sign-in branding guidelines require the full-color "G"; Foundation only ships a
// monochrome glyph.
// TODO: Replace this with Builder Icons when the full-color icon is available.
const GoogleLogo = (): React.JSX.Element => (
  <img src={assetUrl(googleLogo)} alt="" width={16} height={16} aria-hidden="true" />
);

// Consumers that cannot render a node in place of the logo (such as a Foundation Snackbar, whose
// `icon` is a class string) can paint the same asset from CSS with this resolved URL.
export const googleLogoAssetUrl = assetUrl(googleLogo);

export default GoogleLogo;

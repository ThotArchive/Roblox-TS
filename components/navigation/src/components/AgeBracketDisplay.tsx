import { isBlackbirdUser, type AuthenticatedUser } from "@rbx/core-scripts/meta/user";
import { getAbsoluteUrl } from "@rbx/core-scripts/endpoints";
import { useTranslations } from "@rbx/www-common/i18n";

import VerifiedBadgeIcon from "@rbx/www-common/components/verified-badge";
import DisplayNameBadges from "@rbx/identity-badges/DisplayNameBadges";
import { PLUS_BADGE_ARIA_LABEL, PLUS_BADGE_ARIA_LABEL_KEY } from "@rbx/identity-badges/constants";
import { useNavCapability } from "../util/navCapabilities";
import { useNavUser } from "../util/navUser";
import Link from "./NavLink";

const useDisplayName = (user: AuthenticatedUser) => user.displayName ?? "";
const useVerifiedBadge = (user: AuthenticatedUser) => user.hasVerifiedBadge;
const usePlusBadgeDisabled = () => false;

function AgeBracketDisplayContent({ user }: { user: AuthenticatedUser }) {
  const tBadges = useTranslations("Feature.ProfileBadges");
  const tSubscription = useTranslations("Feature.RobloxSubscription");
  const AvatarHeadshot = useNavCapability("AvatarHeadshot");
  const nameForDisplay = (useNavCapability("useLiveUserNameForDisplay") ?? useDisplayName)(user);
  const hasVerifiedBadge = (useNavCapability("useHasVerifiedBadge") ?? useVerifiedBadge)(user);
  const isPlusBadgeEnabled = (useNavCapability("useIsPlusBadgeEnabled") ?? usePlusBadgeDisabled)();

  const badgeToRender = hasVerifiedBadge ? (
    <section>
      <VerifiedBadgeIcon
        className="verified-badge-icon-header"
        size="Small"
        titleText={tBadges("Creator.VerifiedBadgeIconAccessibilityText")}
      />
    </section>
  ) : null;

  const showPlusBadge = isPlusBadgeEnabled && isBlackbirdUser();

  return (
    <li className="age-bracket-label text-header">
      <Link
        className="text-link dynamic-overflow-container"
        url={getAbsoluteUrl(`/users/${user.id}/profile`)}
      >
        <span className="avatar avatar-headshot-xs">
          {AvatarHeadshot ? (
            <AvatarHeadshot
              containerClass="avatar-card-image flex"
              userId={user.id ?? 0}
              altName={user.name ?? undefined}
            />
          ) : null}
        </span>
        <span className="text-overflow age-bracket-label-username font-caption-header">
          {nameForDisplay}
        </span>
        {badgeToRender}
        {showPlusBadge ? (
          <section className="age-bracket-label-plus-badge">
            <DisplayNameBadges
              isRobloxPlus
              size="Small"
              plusBadgeAriaLabel={
                tSubscription.has(PLUS_BADGE_ARIA_LABEL_KEY)
                  ? tSubscription(PLUS_BADGE_ARIA_LABEL_KEY)
                  : PLUS_BADGE_ARIA_LABEL
              }
            />
          </section>
        ) : null}
      </Link>
    </li>
  );
}

export default function AgeBracketDisplay() {
  const user = useNavUser();
  return user == null ? null : <AgeBracketDisplayContent user={user} />;
}

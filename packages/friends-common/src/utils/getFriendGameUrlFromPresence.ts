import environmentUrls from "@rbx/environment-urls";
import Presence from "@rbx/presence";

export function getFriendGameUrlFromPresence(
  presence: ReturnType<typeof Presence.usePresence>,
): string {
  return presence.userPresenceType === Presence.PresenceType.Game && presence.gameId != null
    ? `${environmentUrls.websiteUrl}/games/${presence.placeId ?? ""}`
    : "";
}

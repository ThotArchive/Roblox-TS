import environmentUrls from "@rbx/environment-urls";

export function getFriendProfileUrl(userId: number | string): string {
  return `${environmentUrls.websiteUrl}/users/${userId}/profile`;
}

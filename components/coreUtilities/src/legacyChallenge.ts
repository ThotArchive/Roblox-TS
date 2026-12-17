import type { LegacyChallenge } from "@rbx/www-common/http";

type ChallengeServiceHost = {
  AccountIntegrityChallengeService?: { Generic?: LegacyChallenge };
};

export const getLegacyChallenge = (): LegacyChallenge | undefined =>
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  (window.Roblox as unknown as ChallengeServiceHost).AccountIntegrityChallengeService?.Generic;

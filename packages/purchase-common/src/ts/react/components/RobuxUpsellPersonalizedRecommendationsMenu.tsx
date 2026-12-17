import React, { useEffect, useState } from "react";
import {
  Icon,
  IconButton,
  Menu,
  MenuItem,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@rbx/foundation-ui";
import { type PurchaseTranslate } from "../itemPurchase/useTranslate";
import { ASSET_TYPE_ENUM } from "../../core/services/itemPurchaseUpsellService/constants/upsellConstants";
import guacService from "../services/guacService";

export const PERSONALIZED_RECOMMENDATIONS_SETTINGS_URL =
  "/my/account#!/personalized-recommendations";

const EXPERIENCE_ASSET_TYPES: readonly string[] = [
  ASSET_TYPE_ENUM.GAME_PASS,
  ASSET_TYPE_ENUM.DEVELOPER_PRODUCT,
  ASSET_TYPE_ENUM.PRIVATE_SERVER,
  ASSET_TYPE_ENUM.SUBSCRIPTION,
  ASSET_TYPE_ENUM.PLACE,
];

export type RobuxUpsellPersonalizedRecommendationsMenuProps = {
  translate: PurchaseTranslate;
  assetType: string;
};

/**
 * Three-dot menu on the upsell's item row that opens the Personalized recommendations settings
 * (EU DSA Article 38). Experience purchases use the Experience Details surface and every other
 * purchase (avatar items) uses Marketplace. Renders nothing unless that surface's app-policy field
 * is true, including while the policy loads and when the request fails.
 */
const RobuxUpsellPersonalizedRecommendationsMenu: React.FC<
  RobuxUpsellPersonalizedRecommendationsMenuProps
> = ({ translate, assetType }) => {
  const isExperiencePurchase = EXPERIENCE_ASSET_TYPES.includes(assetType);
  const [shouldShow, setShouldShow] = useState(false);

  useEffect(() => {
    let cancelled = false;
    guacService
      .getRobuxUpsellPersonalizedRecommendationsPolicy()
      .then(policy => {
        if (!cancelled) {
          setShouldShow(
            isExperiencePurchase ? policy.showExperienceDetails : policy.showMarketplace,
          );
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isExperiencePurchase]);

  if (!shouldShow) {
    return null;
  }

  const label = translate("Action.ContentPersonalization") || "Content personalization";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton
          className="bg-none shrink-0"
          icon="icon-regular-three-dots-horizontal"
          ariaLabel={label}
          variant="Utility"
          size="Small"
        />
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" ariaLabel={label}>
        <Menu size="Medium">
          <MenuItem
            value="personalized-recommendations"
            as="a"
            href={PERSONALIZED_RECOMMENDATIONS_SETTINGS_URL}
            title={label}
            leading={<Icon name="icon-regular-gear" />}
          />
        </Menu>
      </PopoverContent>
    </Popover>
  );
};

export default RobuxUpsellPersonalizedRecommendationsMenu;

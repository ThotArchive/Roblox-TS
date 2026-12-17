import { removeUrlLocale, supportLocalizedUrls } from "@rbx/core-scripts/endpoints";
import { paymentFlowAnalyticsService } from "@rbx/payments/payments-flow-analytics";
import type { UpsellTranslationResource } from "../constants/serviceTypeDefinitions";
import {
  ASSET_TYPE_ENUM,
  GAMES_PAGE_PREFIX,
  LANG_KEYS,
  UPSELL_COUNTER_NAMES,
} from "../constants/upsellConstants";
import formattingRobux from "../utils/common/formattingRobux";
import { redirectToCustomizeAvatar, redirectToItemPath } from "../utils/common/redirectionHelpers";
import LoadingOverlay from "../components/LoadingOverlay";
import { ItemPurchaseObject } from "../constants/serviceTypeDefinitions";
import openDialog from "./openDialog";
import reportCounter from "../utils/common/reportCounter";

export default function openNewPurchaseSucceededModal(
  itemPurchaseObj: ItemPurchaseObject,
  robuxLeft: number,
  translationResource: UpsellTranslationResource,
  loadingOverlay: LoadingOverlay,
) {
  const bodyUserBalanceNow = `<span>${translationResource.get(
    LANG_KEYS.purchaseSucceededRobuxBalanceMessage,
    { userRobuxBalance: formattingRobux(robuxLeft) },
  )}</span>`;

  const dialogBody = `<div class='item-content'>
        <div class='item-card-container item-preview'>
          <div class='item-card-thumb'>
            <img alt='item preview' src='${itemPurchaseObj.itemThumbnailUrl}'/>
          </div>
        </div>
        <div class='text-center'>
          ${translationResource.get(LANG_KEYS.purchaseSucceededMessage, {
            assetName: itemPurchaseObj.assetName,
          })}
          ${bodyUserBalanceNow}
        </div>
      </div>`;
  const isGamePassOrSubscription =
    itemPurchaseObj.assetType === ASSET_TYPE_ENUM.GAME_PASS ||
    itemPurchaseObj.assetType === ASSET_TYPE_ENUM.SUBSCRIPTION;
  const acceptText = isGamePassOrSubscription
    ? translationResource.get(LANG_KEYS.okAction, {})
    : translationResource.get(LANG_KEYS.equipMyAvatarAction, {});
  openDialog({
    titleText: translationResource.get(LANG_KEYS.purchaseSucceededHeading, {}),
    bodyContent: dialogBody,
    declineText: translationResource.get(LANG_KEYS.backToShopAction, {}),
    acceptText,
    onAccept: () => {
      paymentFlowAnalyticsService.sendUserPurchaseFlowEvent({
        triggerContext:
          paymentFlowAnalyticsService.ENUM_TRIGGERING_CONTEXT.WEB_CATALOG_ROBUX_UPSELL,
        isMidPurchaseStep: true,
        viewName: paymentFlowAnalyticsService.ENUM_VIEW_NAME.SUCCESS,
        purchaseEventType: paymentFlowAnalyticsService.ENUM_PURCHASE_EVENT_TYPE.USER_INPUT,
        viewMessage: paymentFlowAnalyticsService.ENUM_VIEW_MESSAGE.OK,
        eventMetadata: { item_type: itemPurchaseObj.assetType, item_id: itemPurchaseObj.productId },
        isTerminalView: true,
      });
      reportCounter(
        UPSELL_COUNTER_NAMES.AutoPurchaseSucceedEquipMyAvatar,
        itemPurchaseObj.assetType,
      );
      let { itemPath } = itemPurchaseObj;
      if (supportLocalizedUrls) {
        itemPath = removeUrlLocale(itemPath);
      }
      if (!isGamePassOrSubscription) {
        redirectToCustomizeAvatar();
      } else if (itemPath.startsWith(GAMES_PAGE_PREFIX)) {
        redirectToItemPath(`${itemPurchaseObj.itemPath}?#!/store`); // ? mark to avoid same url no redirection
      } else {
        redirectToItemPath(itemPurchaseObj.itemPath);
      }
      return false;
    },
    onDecline: () => {
      // Show the overlay to avoid go back to the page with the Buy Button still showing ups
      loadingOverlay.show();
      paymentFlowAnalyticsService.sendUserPurchaseFlowEvent({
        triggerContext:
          paymentFlowAnalyticsService.ENUM_TRIGGERING_CONTEXT.WEB_CATALOG_ROBUX_UPSELL,
        isMidPurchaseStep: true,
        viewName: paymentFlowAnalyticsService.ENUM_VIEW_NAME.SUCCESS,
        purchaseEventType: paymentFlowAnalyticsService.ENUM_PURCHASE_EVENT_TYPE.USER_INPUT,
        viewMessage: paymentFlowAnalyticsService.ENUM_VIEW_MESSAGE.CANCEL,
        eventMetadata: { item_type: itemPurchaseObj.assetType, item_id: itemPurchaseObj.productId },
        isTerminalView: true,
      });
      reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseSucceedBackToShop, itemPurchaseObj.assetType);
      redirectToItemPath(itemPurchaseObj.itemPath);
      return false;
    },
    onCancel: () => {
      loadingOverlay.show();
      paymentFlowAnalyticsService.sendUserPurchaseFlowEvent({
        triggerContext:
          paymentFlowAnalyticsService.ENUM_TRIGGERING_CONTEXT.WEB_CATALOG_ROBUX_UPSELL,
        isMidPurchaseStep: true,
        viewName: paymentFlowAnalyticsService.ENUM_VIEW_NAME.SUCCESS,
        purchaseEventType: paymentFlowAnalyticsService.ENUM_PURCHASE_EVENT_TYPE.USER_INPUT,
        viewMessage: paymentFlowAnalyticsService.ENUM_VIEW_MESSAGE.CANCEL,
        eventMetadata: { item_type: itemPurchaseObj.assetType, item_id: itemPurchaseObj.productId },
        isTerminalView: true,
      });
      reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseSucceedClose, itemPurchaseObj.assetType);
      redirectToItemPath(itemPurchaseObj.itemPath);
      return false;
    },
    allowHtmlContentInBody: true,
    allowHtmlContentInFooter: false,
    fieldValidationRequired: true,
    showDecline: !isGamePassOrSubscription,
    dismissable: false,
    xToCancel: true,
  });
}

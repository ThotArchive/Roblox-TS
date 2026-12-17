/*
 * This file is implementation of ItemPurchaseForDialog's purchaseItem method
 * This method was implemented in the WebSites: https://github.rbx.com/Roblox/web-platform/blob/186bc2798a9b636ef94f884de652d9554e4518ad/Web/RobloxWebSite/js/ItemPurchaseForDialog/ItemPurchaseForDialog.js#L99
 * In order to control the auto purchase flow, we have to rewrite part of the method.
 */
import { EnvironmentUrls } from "@rbx/environment-urls";
import { sendEventWithTarget, targetTypes } from "@rbx/core-scripts/event-stream";
import { UrlSearchParams } from "@rbx/core-lib/url";
import { getCurrentUser } from "@rbx/www-common/user/client";
import { generateRandomUuid } from "@rbx/core-lib/uuid";
import * as httpService from "@rbx/core-scripts/http";
import type { UpsellTranslationResource } from "../../constants/serviceTypeDefinitions";
import getLegacyServices from "../common/legacyServices";
import {
  ItemPurchaseObject,
  PurchaseResponse,
  PurchaseResponseError,
} from "../../constants/serviceTypeDefinitions";
import LoadingOverlay from "../../components/LoadingOverlay";
import openNewPurchaseSucceededModal from "../../modals/openNewPurchaseSucceededModal";
import {
  ASSET_TYPE_ENUM,
  COLLECTIBLE_ITEM_INSTANCE_PURCHASE_API,
  COLLECTIBLE_ITEM_PURCHASE_API,
  GAME_PASS_PURCHASE_API,
  ORIGINAL_PURCHASE_API,
  SUBSCRIPTION_PURCHASE_WITH_ROBUX_API,
  UPSELL_COUNTER_NAMES,
} from "../../constants/upsellConstants";
import { invalidateCurrentAutoPurchaseFlow } from "../common/invalidationHelpers";
import openTryAgainLaterErrorModal from "../../modals/openTryAgainLaterErrorModal";
import reportCounter from "../common/reportCounter";

// Uses the .NET ItemPurchase error view when that bundle is loaded, otherwise the try-again modal.
function openErrorView(
  error: Record<string, unknown>,
  itemPurchaseObj: ItemPurchaseObject,
  translationResource: UpsellTranslationResource,
) {
  const itemPurchase = getLegacyServices().ItemPurchase;
  if (itemPurchase) {
    itemPurchase().openErrorView(error);
  } else {
    openTryAgainLaterErrorModal(itemPurchaseObj, translationResource);
  }
}

function getAssetAcquiredAnalyticsVariables(itemId: string | undefined) {
  const searchParams = UrlSearchParams.parse(window.location.search, false);
  const param = (name: string) => searchParams.get(name) ?? undefined;

  return {
    assetId: itemId,
    category: param("Category"),
    creatorId: param("CreatorId"),
    genre: param("GenreCsv"),
    page: param("Page"),
    position: param("Position"),
    searchKeyword: param("SearchKeyword"),
    sortAggregation: param("SortAggregation"),
    sortType: param("SortType"),
    userId: getCurrentUser()?.id,
    searchId: param("SearchId"),
  };
}

async function purchaseWithUrl(
  urlString: string,
  itemPurchaseObj: ItemPurchaseObject,
  loadingOverlay: LoadingOverlay,
  translationResource: UpsellTranslationResource,
): Promise<void> {
  const urlConfig = {
    url: urlString,
    withCredentials: true,
    retryable: false,
    noCache: true,
    noPragma: true,
  };
  try {
    const requestBody = {
      expectedCurrency: itemPurchaseObj.expectedCurrency,
      expectedPrice: itemPurchaseObj.expectedPrice,
      expectedSellerId: itemPurchaseObj.expectedSellerId,
      expectedPromoId: itemPurchaseObj.expectedPromoId,
      userAssetId: itemPurchaseObj.userAssetId,
      collectibleItemId: itemPurchaseObj.itemDetail?.collectibleItemId,
      collectibleProductId: itemPurchaseObj.itemDetail?.collectibleProductId,
      expectedPurchaserId: getCurrentUser()?.id,
      expectedPurchaserType: "User",
      idempotencyKey: generateRandomUuid(),
      // Marketplace offers the user accepted; required for the discounted
      // expectedPrice to be honored by the collectible purchase API.
      ...(itemPurchaseObj.offerIds?.length ? { offerIds: itemPurchaseObj.offerIds } : {}),
      // Game passes only; the collectible and economy purchase APIs share this body.
      ...(itemPurchaseObj.assetType === ASSET_TYPE_ENUM.GAME_PASS && itemPurchaseObj.surface
        ? { purchasePayload: { surface: itemPurchaseObj.surface } }
        : {}),
    };

    const response = await httpService.post<PurchaseResponse>(urlConfig, requestBody);

    const purchaseResult = response.data;
    if (purchaseResult.statusCode === 500) {
      reportCounter(
        UPSELL_COUNTER_NAMES.AutoPurchaseErrorFromPurchaseApi,
        itemPurchaseObj.assetType,
      );
      if (purchaseResult.showDivID === undefined) {
        purchaseResult.showDivID = purchaseResult.showDivId;
      }
      if (purchaseResult.AssetID === undefined) {
        purchaseResult.AssetID = purchaseResult.assetId;
      }
      loadingOverlay.hide();
      openErrorView(purchaseResult, itemPurchaseObj, translationResource);
      invalidateCurrentAutoPurchaseFlow();
      return Promise.resolve(); // let the original error flow handle the error, reject will handle twice by catch
    }

    if (itemPurchaseObj.isLibrary) {
      const obj = getAssetAcquiredAnalyticsVariables(purchaseResult.assetId);
      sendEventWithTarget("LibraryAssetAcquired", "Marketplace", obj, targetTypes.WWW);
    }

    reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseSucceed, itemPurchaseObj.assetType);

    loadingOverlay.hide();
    const robuxLeft = itemPurchaseObj.userBalance - itemPurchaseObj.expectedPrice;
    openNewPurchaseSucceededModal(itemPurchaseObj, robuxLeft, translationResource, loadingOverlay);
    return Promise.resolve();
  } catch (purchaseErr) {
    loadingOverlay.hide();

    reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseFailed, itemPurchaseObj.assetType);

    const purchaseErrData = purchaseErr as PurchaseResponseError;
    if (typeof purchaseErr !== "object" || !("responseText" in purchaseErrData.request)) {
      return Promise.reject(purchaseErrData.request);
    }

    const purchaseError = purchaseErrData.request;
    if (purchaseError.responseText === "Bad Request") {
      openTryAgainLaterErrorModal(itemPurchaseObj, translationResource);
    } else {
      try {
        const errObj = JSON.parse(purchaseError.responseText || "") as { [key: string]: unknown };
        openErrorView(errObj, itemPurchaseObj, translationResource);
        invalidateCurrentAutoPurchaseFlow();
      } catch (parseErr) {
        return Promise.reject(parseErr);
      }
    }
    return Promise.reject(purchaseErr);
  }
}

async function purchaseSubscriptionWithRobux(
  urlString: string,
  itemPurchaseObj: ItemPurchaseObject,
  loadingOverlay: LoadingOverlay,
  translationResource: UpsellTranslationResource,
): Promise<void> {
  const urlConfig = {
    url: urlString,
    withCredentials: true,
    retryable: false,
    noCache: true,
    noPragma: true,
  };
  try {
    await httpService.post(urlConfig, {
      priceInRobux: itemPurchaseObj.expectedPrice,
      // Idempotency key for this purchase request (matches the item-purchase body above).
      idempotencyKey: generateRandomUuid(),
    });

    reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseSucceed, itemPurchaseObj.assetType);
    loadingOverlay.hide();
    const robuxLeft = itemPurchaseObj.userBalance - itemPurchaseObj.expectedPrice;
    openNewPurchaseSucceededModal(itemPurchaseObj, robuxLeft, translationResource, loadingOverlay);
    return Promise.resolve();
  } catch (purchaseErr) {
    loadingOverlay.hide();
    reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseFailed, itemPurchaseObj.assetType);
    openTryAgainLaterErrorModal(itemPurchaseObj, translationResource);
    return Promise.reject(purchaseErr);
  }
}

export default async function initiateAutoPurchaseItem(
  itemPurchaseObj: ItemPurchaseObject,
  // TODO(PR B / Layer-2): reorder so the defaulted param is last (moved verbatim
  // from Roblox.Purchase.WebApp; Step 1 keeps the signature unchanged).
  // eslint-disable-next-line @typescript-eslint/default-param-last
  purchaseCallback:
    | ((obj: { [k: string]: unknown }) => Promise<void>)
    | null
    | undefined = undefined,
  loadingOverlay: LoadingOverlay,
  translationResource: UpsellTranslationResource,
): Promise<void> {
  if (itemPurchaseObj.itemContainerElemClassList?.contains("btn-disabled-primary")) {
    return Promise.resolve();
  }

  const gamePassPurchasingUrl = `${EnvironmentUrls.apiGatewayUrl}${GAME_PASS_PURCHASE_API.replace(
    "{productId}",
    itemPurchaseObj.productId,
  )}`;
  const economyApiUrl = `${EnvironmentUrls.economyApi}${ORIGINAL_PURCHASE_API.replace(
    "{productId}",
    itemPurchaseObj.productId,
  )}`;

  let collectibleItemPurchaseApiURL;
  if (itemPurchaseObj.itemDetail?.collectibleItemId) {
    const collectibleApiPath = itemPurchaseObj.itemDetail.collectibleItemInstanceId
      ? COLLECTIBLE_ITEM_INSTANCE_PURCHASE_API
      : COLLECTIBLE_ITEM_PURCHASE_API;

    collectibleItemPurchaseApiURL = `${EnvironmentUrls.apiGatewayUrl}${collectibleApiPath.replace(
      "{collectibleItemId}",
      itemPurchaseObj.itemDetail.collectibleItemId,
    )}`;
  }

  if (purchaseCallback) {
    return purchaseCallback({
      productId: itemPurchaseObj.productId,
      expectedPrice: itemPurchaseObj.expectedPrice,
      expectedCurrency: itemPurchaseObj.expectedCurrency,
      expectedPromoId: itemPurchaseObj.expectedPromoId?.toString(),
      expectedSellerId: itemPurchaseObj.expectedSellerId,
      userAssetId: itemPurchaseObj.userAssetId?.toString(),
    });
  }

  reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseStarted, itemPurchaseObj.assetType);

  if (itemPurchaseObj.itemDetail?.subscriptionTargetKey) {
    const subscriptionPurchaseUrl = `${
      EnvironmentUrls.apiGatewayUrl
    }${SUBSCRIPTION_PURCHASE_WITH_ROBUX_API.replace(
      "{subscriptionTargetKey}",
      itemPurchaseObj.itemDetail.subscriptionTargetKey,
    )}`;
    return purchaseSubscriptionWithRobux(
      subscriptionPurchaseUrl,
      itemPurchaseObj,
      loadingOverlay,
      translationResource,
    );
  }

  if (itemPurchaseObj.assetType === ASSET_TYPE_ENUM.GAME_PASS) {
    return purchaseWithUrl(
      gamePassPurchasingUrl,
      itemPurchaseObj,
      loadingOverlay,
      translationResource,
    );
  }

  if (collectibleItemPurchaseApiURL) {
    return purchaseWithUrl(
      collectibleItemPurchaseApiURL,
      itemPurchaseObj,
      loadingOverlay,
      translationResource,
    );
  }

  return purchaseWithUrl(economyApiUrl, itemPurchaseObj, loadingOverlay, translationResource);
}

import International from "@rbx/core-scripts/intl";
import { TranslationResourceProvider } from "@rbx/core-scripts/intl/translation";
import { getLocaleFromDocument } from "@rbx/www-common/intl";
import type { AxiosResponse } from "@rbx/core-scripts/http";
import * as upsellUtil from "@rbx/core-scripts/util/upsell";
import { paymentFlowAnalyticsService } from "@rbx/payments/payments-flow-analytics";
import type {
  InsufficientFundsErrorObject,
  ItemDetailElementDataset,
  ItemDetailObject,
  ItemPurchaseAjaxDataObject,
  ItemPurchaseObject,
  UpsellIntl,
  UpsellProduct,
  UpsellServiceState,
  UpsellTranslationProvider,
  UpsellTranslationResource,
} from "./constants/serviceTypeDefinitions";
import {
  GAME_PASS_STORE_TAB_ON_GAME_PAGE_HTML_ELEMENT_ID,
  GAMES_PAGE_PREFIX,
  ITEM_CONTAINER_HTML_ELEMENT_ID,
  ITEM_PURCHASE_AJAX_DATA_HTML_ELEMENT_ID,
  ITEM_UPSELL_EVENTS,
  LANG_KEYS,
  PERIODICAL_BALANCE_CHECK_INTERVAL_TIME,
  PERIODICAL_BALANCE_CHECK_RETRY_TIMES,
  PURCHASE_DIALOG_NAMESPACE,
  UPSELL_COUNTER_NAMES,
  UPSELL_COUNTER_NO_TYPE_PARSED_PLACEHOLDER,
} from "./constants/upsellConstants";
import fetchAvailableUpsellProduct from "./utils/startItemUpsell/fetchAvailableUpsellProduct";
import openNewInsufficientRobuxModal from "./modals/openNewInsufficientRobuxModal";
import LoadingOverlay from "./components/LoadingOverlay";
import {
  validateEnvSettings,
  preProcessData,
} from "./utils/autoPurchase/autoPurchaseProcessHelpers";
import initiateAutoPurchaseItem from "./utils/autoPurchase/initiateAutoPurchaseItem";
import fetchUserBalance from "./utils/autoPurchase/fetchUserBalance";
import openTryAgainLaterErrorModal from "./modals/openTryAgainLaterErrorModal";
import { invalidateCurrentAutoPurchaseFlow } from "./utils/common/invalidationHelpers";
import PreProcessThumbnailUrl from "./utils/startItemUpsell/startItemUpsellHelpers";
import reportCounter from "./utils/common/reportCounter";
import sendEvent from "./utils/common/sendEvent";
import openInsufficientRobuxExceedLargestPackageModal from "./modals/openInsufficientRobuxExceedLargestPackageModal";
import getShouldShowVng from "./api/universalAppConfiguration";
import openVngInsufficientRobuxModal from "./modals/openVngInsufficientRobuxModal";

/** Translations from the host page. Without them the service reads `window.Roblox.Lang` (.NET). */
export type UpsellHostTranslations = {
  intlProvider: UpsellTranslationProvider;
};

export default class ItemPurchaseUpsellService {
  private readonly intl: UpsellIntl;

  private readonly intlProvider: UpsellTranslationProvider;

  private readonly translationResource: UpsellTranslationResource;

  private readonly loadingOverlay: LoadingOverlay;

  private _state: UpsellServiceState = {
    purchased: false,
    retryRemainTimes: PERIODICAL_BALANCE_CHECK_RETRY_TIMES,
    timeoutHandle: null,
  };

  constructor(hostTranslations?: UpsellHostTranslations) {
    // The locale meta tag Intl reads is .NET-only; a host page has the locale on <html lang>.
    const intl = new International(hostTranslations ? getLocaleFromDocument() : undefined);
    this.intl = intl;
    this.intlProvider = hostTranslations?.intlProvider ?? new TranslationResourceProvider(intl);
    this.translationResource = this.intlProvider.getTranslationResource(PURCHASE_DIALOG_NAMESPACE);
    this.loadingOverlay = new LoadingOverlay();
  }

  public async startItemUpsellProcess(
    errorObject: InsufficientFundsErrorObject,
    itemDetail: ItemDetailObject,
    startOriginalFlowCallback: (e?: InsufficientFundsErrorObject) => void,
    itemPurchaseDataElementMap = document.getElementById(ITEM_PURCHASE_AJAX_DATA_HTML_ELEMENT_ID)
      ?.dataset,
    shouldShowUnifiedPurchaseModal = false,
  ): Promise<InsufficientFundsErrorObject | void> {
    const itemPurchaseAjaxData = itemPurchaseDataElementMap as
      | ItemPurchaseAjaxDataObject
      | undefined;
    if (
      !itemPurchaseAjaxData ||
      itemDetail.isLimited ||
      itemDetail?.buyButtonElementDataset?.assetType === "Product"
    ) {
      startOriginalFlowCallback(errorObject);
      return Promise.reject(errorObject);
    }
    const pathMatches: RegExpMatchArray | null =
      upsellUtil.constants.UPSELL_TARGET_ITEM_URL_REGEX.exec(window.location.pathname);

    upsellUtil.constants.UPSELL_TARGET_ITEM_URL_REGEX.lastIndex = 0; // regex pointer rewind
    if (Array.isArray(pathMatches)) {
      try {
        const shouldShowVng: boolean = await getShouldShowVng();
        if (shouldShowVng) {
          paymentFlowAnalyticsService.startRobuxUpsellFlow({
            assetType: itemDetail.buyButtonElementDataset?.assetType ?? "",
            isReseller: !!itemDetail.buyButtonElementDataset?.userassetId,
            itemId: itemDetail.buyButtonElementDataset?.productId,
          });
          itemPurchaseAjaxData.thumbnailImageUrl = PreProcessThumbnailUrl(
            itemPurchaseAjaxData,
            itemDetail.buyButtonElementDataset,
          );
          openVngInsufficientRobuxModal(
            itemDetail,
            itemPurchaseAjaxData,
            this.translationResource,
            this.intlProvider,
          );
          return Promise.resolve();
        }

        const upsellProductResponse: AxiosResponse<UpsellProduct> =
          await fetchAvailableUpsellProduct(itemPurchaseAjaxData, itemDetail);
        if (upsellProductResponse.status === 200) {
          paymentFlowAnalyticsService.startRobuxUpsellFlow({
            assetType: itemDetail.buyButtonElementDataset?.assetType ?? "",
            isReseller: !!itemDetail.buyButtonElementDataset?.userassetId,
            itemId: itemDetail.buyButtonElementDataset?.productId,
          });
          itemPurchaseAjaxData.thumbnailImageUrl = PreProcessThumbnailUrl(
            itemPurchaseAjaxData,
            itemDetail.buyButtonElementDataset,
          );

          openNewInsufficientRobuxModal(
            errorObject,
            itemDetail,
            itemPurchaseAjaxData,
            upsellProductResponse.data,
            this.intl,
            this.intlProvider.getTranslationResource(PURCHASE_DIALOG_NAMESPACE),
            this.intlProvider,
            shouldShowUnifiedPurchaseModal,
          );
          return Promise.resolve();
        }
        if (upsellProductResponse.status === 204) {
          reportCounter(
            UPSELL_COUNTER_NAMES.UpsellFailedDueToNoAvailablePackage,
            itemDetail.buyButtonElementDataset?.assetType,
          );
        } else {
          reportCounter(
            UPSELL_COUNTER_NAMES.UpsellFailedDueToFailedPackageRequest,
            itemDetail.buyButtonElementDataset?.assetType,
          );
        }
      } catch (e) {
        reportCounter(
          UPSELL_COUNTER_NAMES.UpsellFailed,
          itemDetail.buyButtonElementDataset?.assetType,
        );
        startOriginalFlowCallback(errorObject);
        return Promise.reject(e);
      }
    }

    startOriginalFlowCallback(errorObject);
    return Promise.reject(errorObject);
  }

  public showExceedLargestInsufficientRobuxModal(
    robuxShortfallPrice: number,
    itemDetailDataset: ItemDetailElementDataset,
    startOriginalInsufficientFundsViewCallback: () => void,
    itemPurchaseDataElementMap = document.getElementById(ITEM_PURCHASE_AJAX_DATA_HTML_ELEMENT_ID)
      ?.dataset,
    shouldShowUnifiedPurchaseModal = false,
  ) {
    reportCounter(UPSELL_COUNTER_NAMES.UpsellExceedLargestEntryPoint, itemDetailDataset?.assetType);
    const itemPurchaseAjaxData = itemPurchaseDataElementMap as
      | ItemPurchaseAjaxDataObject
      | undefined;
    if (!itemPurchaseAjaxData?.imageurl) {
      reportCounter(
        UPSELL_COUNTER_NAMES.UpsellExceedLargestNoThumbnailImage,
        itemDetailDataset?.assetType,
      );
      startOriginalInsufficientFundsViewCallback();
      return;
    }
    try {
      paymentFlowAnalyticsService.startRobuxUpsellFlow({
        assetType: itemDetailDataset?.assetType ?? "",
        isReseller: !!itemDetailDataset?.userassetId,
        itemId: itemDetailDataset?.productId,
      });
      openInsufficientRobuxExceedLargestPackageModal(
        robuxShortfallPrice,
        itemPurchaseAjaxData.imageurl,
        itemDetailDataset,
        this.intlProvider.getTranslationResource(PURCHASE_DIALOG_NAMESPACE),
        shouldShowUnifiedPurchaseModal,
      );
      reportCounter(
        UPSELL_COUNTER_NAMES.UpsellExceedLargestModalExpTrue,
        itemDetailDataset?.assetType,
      );
    } catch (e) {
      reportCounter(
        UPSELL_COUNTER_NAMES.UpsellExceedLargestModalExpError,
        itemDetailDataset?.assetType,
      );
      startOriginalInsufficientFundsViewCallback();
    }
  }

  public async initiateAutoPurchase(
    itemAbsolutePath: string,
    purchaseCallback: ((obj: { [k: string]: unknown }) => Promise<void>) | null | undefined,
    itemPurchaseDataElement = document.getElementById(ITEM_PURCHASE_AJAX_DATA_HTML_ELEMENT_ID),
    itemContainerElement = document.getElementById(ITEM_CONTAINER_HTML_ELEMENT_ID), // not such an element with id item container on the game page
  ): Promise<void> {
    // init state
    this._state = {
      purchased: false,
      retryRemainTimes: PERIODICAL_BALANCE_CHECK_RETRY_TIMES,
      timeoutHandle: null,
    };

    this.loadingOverlay.show();
    reportCounter(
      UPSELL_COUNTER_NAMES.AutoPurchaseEntryPoint,
      UPSELL_COUNTER_NO_TYPE_PARSED_PLACEHOLDER, // it will record as catalog, but this metric would serve the purpose of finding how many users redirected back
    );

    let itemPurchaseObj;
    try {
      // Step 1. Process and collect pre-existing data from HTML element
      validateEnvSettings(itemAbsolutePath); // basic validation
      itemPurchaseObj = await preProcessData(
        itemContainerElement,
        itemContainerElement?.dataset,
        itemPurchaseDataElement?.dataset,
        itemAbsolutePath,
      );
    } catch (e) {
      this.loadingOverlay.hide();
      invalidateCurrentAutoPurchaseFlow();
      return Promise.resolve();
    }
    const purchasingItemLabel = this.translationResource.get(LANG_KEYS.purchasingTheItemLabel, {});
    const currentBalance = itemPurchaseObj.userBalance;
    const expectedItemPrice = itemPurchaseObj.expectedPrice;

    try {
      // Step 2. if game page, switch the tab
      if (itemAbsolutePath.startsWith(GAMES_PAGE_PREFIX)) {
        document.getElementById(GAME_PASS_STORE_TAB_ON_GAME_PAGE_HTML_ELEMENT_ID)?.click();
      }

      // Step 3. first attempt to purchase using the balance from the HTML Element dataset
      if (currentBalance > expectedItemPrice) {
        // purchase if already enough robux
        this.loadingOverlay.updateMessage(purchasingItemLabel);
        await initiateAutoPurchaseItem(
          itemPurchaseObj,
          purchaseCallback,
          this.loadingOverlay,
          this.translationResource,
        );
        this._state.purchased = true;
        return Promise.resolve();
      }
      // Step 4. second attempt to purchase using the balance fetched from server
      // initiate periodical checking using recursive calls
      await this._checkBalanceAndPurchase(itemPurchaseObj, purchaseCallback);
    } catch (e) {
      this.loadingOverlay.hide();
      reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseFailed, itemPurchaseObj?.assetType);
      sendEvent(ITEM_UPSELL_EVENTS.CONTEXT_NAME.UPSELL_FAILED, {
        itemPurchaseObj,
        error: e,
      });
      invalidateCurrentAutoPurchaseFlow();
    }
    return Promise.resolve();
  }

  private readonly _checkBalanceAndPurchase = async (
    itemPurchaseObj: ItemPurchaseObject,
    purchaseCallback: ((obj: { [k: string]: unknown }) => Promise<void>) | null | undefined,
  ): Promise<void> => {
    if (this._state.purchased) {
      return Promise.resolve();
    }
    try {
      const waitingForRobuxGranted = this.translationResource.get(
        LANG_KEYS.waitingForRobuxLabel,
        {},
      );
      this.loadingOverlay.updateMessage(waitingForRobuxGranted);
      const balance = await fetchUserBalance();

      // eslint-disable-next-line no-param-reassign
      itemPurchaseObj.userBalance = balance;

      if (balance >= itemPurchaseObj.expectedPrice) {
        await initiateAutoPurchaseItem(
          itemPurchaseObj,
          purchaseCallback,
          this.loadingOverlay,
          this.translationResource,
        );
        this._stopPeriodicChecking();
        this._state.purchased = true;
      }

      if (!this._state.purchased) {
        if (this._state.retryRemainTimes > 0) {
          // recursively check for remaining times
          this._state.timeoutHandle = window.setTimeout(async () => {
            await this._checkBalanceAndPurchase(itemPurchaseObj, purchaseCallback);
          }, PERIODICAL_BALANCE_CHECK_INTERVAL_TIME);

          this._state.retryRemainTimes -= 1;
        } else {
          // Make sure a try-again error show up if the auto-purchase failed after retry used up
          reportCounter(
            UPSELL_COUNTER_NAMES.AutoPurchaseFailedDueToStillLowBalance,
            itemPurchaseObj?.assetType,
          );
          this._processGenericErrorState(itemPurchaseObj);
        }
      }
    } catch (e) {
      reportCounter(UPSELL_COUNTER_NAMES.AutoPurchaseFailed, itemPurchaseObj?.assetType);
      this._processGenericErrorState(itemPurchaseObj);
    }
    return Promise.resolve();
  };

  private readonly _stopPeriodicChecking = () => {
    if (this._state.timeoutHandle) {
      clearTimeout(this._state.timeoutHandle);
      this._state.timeoutHandle = null;
    }
  };

  private readonly _processGenericErrorState = (itemPurchaseObj: ItemPurchaseObject) => {
    this.loadingOverlay.hide();
    openTryAgainLaterErrorModal(itemPurchaseObj, this.translationResource);
    invalidateCurrentAutoPurchaseFlow();
  };
}

/**
 * Transport parameter names for the default `itemAction` event, taken from
 * `ItemActionEvent` (and the messages it embeds) in proto-schemas
 * (eventstream/personalization/item_action_event.proto). `ctx` is listed because
 * the proto names that field `ctx`. The transport adds `evt` and `url` after
 * this point, so those are not listed.
 *
 * This is a plain list, not a check against the generated schema. When the proto
 * gains a field, add its name here to start sending it.
 */
export const ITEM_ACTION_PARAMETER_NAMES: ReadonlySet<string> = new Set([
  // ItemActionEvent
  "lt",
  "contentType",
  "actionType",
  "ctx",
  "collectionId",
  "collectionPosition",
  "totalNumberOfItems",
  "itemId",
  "itemPosition",
  "rowNumber",
  "feedRowNumber",
  "positionInRow",
  "positionInTopic",
  "componentType",
  "itemType",
  // GameActionMetadata, HeroUnitActionMetadata, CurationActionMetadata
  "universeId",
  "placeId",
  "heroUnitId",
  "campaignId",
  // UserActionMetadata
  "presence",
  "presenceUniverseId",
  "friendStatus",
  "sourceCarousel",
  // WebEventBase
  "pageId",
  "refurl",
  "sid",
  "gid",
  // WebSessionInformation
  "homePageSessionInfo",
  "discoverPageSessionInfo",
  "gameSearchSessionInfo",
  "spotlightPageSessionInfo",
  "searchLandingPageSessionInfo",
  "preAuthLandingPageSessionInfo",
]);

/**
 * Transport parameter names for the default `itemImpressions` event, taken from
 * `ItemImpressionsEvent` (and the messages it embeds) in proto-schemas
 * (eventstream/personalization/item_impressions_event.proto). `ctx` is listed
 * because the proto names that field `ctx`. The transport adds `evt` and `url`
 * after this point, so those are not listed.
 *
 * This is a plain list, not a check against the generated schema. When the proto
 * gains a field, add its name here to start sending it.
 */
export const ITEM_IMPRESSIONS_PARAMETER_NAMES: ReadonlySet<string> = new Set([
  // ItemImpressionsEvent
  "lt",
  "contentType",
  "ctx",
  "collectionId",
  "collectionPosition",
  "totalNumberOfItems",
  "itemIds",
  "itemPositions",
  "rowNumbers",
  "feedRowNumbers",
  "positionsInRow",
  "positionsInTopic",
  "hasSponsoredContent",
  "componentType_arr",
  "collectionIdStr",
  "collectionTriggerReason",
  "itemType_arr",
  "interactionUuid",
  // GameImpressionsMetadata, HeroUnitImpressionsMetadata, CurationImpressionsMetadata
  "universeId_arr",
  "placeId_arr",
  "heroUnitId_arr",
  "campaignId",
  // UserImpressionsMetadata, SponsoredImpressionsMetadata
  "presences",
  "presenceUniverseIds",
  "friendStatuses",
  "sourceCarousel",
  "mobileAdvertisingId",
  "adFlag_arr",
  // WebEventBase
  "pageId",
  "refurl",
  "sid",
  "gid",
  // WebSessionInformation
  "homePageSessionInfo",
  "discoverPageSessionInfo",
  "gameSearchSessionInfo",
  "spotlightPageSessionInfo",
  "searchLandingPageSessionInfo",
  "preAuthLandingPageSessionInfo",
]);

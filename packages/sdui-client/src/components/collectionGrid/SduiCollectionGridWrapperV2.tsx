"use client";

import React, { Children, useMemo, useState } from "react";
import { VisuallyHidden } from "@rbx/foundation-ui";
import {
  capCollectionItemConfigs,
  expandManagedList,
  parseCollectionItemSize,
  renderSduiNestedChild,
  resolveCollectionColumnCount,
  type SduiDim,
  type SduiManagedChildList,
  type SduiRendererInjectedProps,
  type SduiResolvedAction,
  type SduiTokenOrLiteral,
} from "@rbx/sdui-core";
import { useSduiLoadMorePagination } from "@rbx/sdui-core/client";
import { Loading, LoadMoreSentinel } from "@rbx/sdui-common";
import { useSduiCollectionItems } from "../useSduiCollectionItems";
import { SduiCollectionGridV2 } from "./SduiCollectionGridV2";
import { buildLoadMoreButtonStyles } from "./collectionGridStyleUtils";

const COLLECTION_COMPONENT_TYPE = "COLLECTION_GRID";
const STANDARD_COLLECTION_ITEM_SIZE = "Small";
const LARGE_GAP = "var(--gap-large)";

export interface SduiCollectionGridWrapperV2Props extends SduiRendererInjectedProps {
  onReachedThresholdFromEnd?: SduiResolvedAction;
  loadMoreButtonComponent?: React.ReactNode | SduiManagedChildList;
  loadingIndicatorAriaLabel?: string;
  /** Space above the Load More button in px or a Foundation padding token path. */
  gapBeforeLoadMoreButton?: SduiTokenOrLiteral;
  headerComponent?: React.ReactNode | SduiManagedChildList;
  items?: SduiManagedChildList;
  collectionItemSize?: string;
  itemHeightFromWidth?: SduiDim;
  maxNumRows?: number;
  impressionEventName?: string;
  skipItemImpressionsLog?: boolean;
  startRowNumber?: number;
  /** Space between rows in px. Defaults to the column gap. */
  rowGap?: number;
}

export function SduiCollectionGridWrapperV2({
  analyticsContext,
  onReachedThresholdFromEnd,
  headerComponent,
  loadMoreButtonComponent,
  loadingIndicatorAriaLabel,
  gapBeforeLoadMoreButton,
  items,
  collectionItemSize,
  itemHeightFromWidth,
  maxNumRows,
  impressionEventName,
  skipItemImpressionsLog,
  startRowNumber,
  rowGap,
}: SduiCollectionGridWrapperV2Props): React.JSX.Element | null {
  const isButtonMode = loadMoreButtonComponent != null;
  const loadingAriaLabel = loadingIndicatorAriaLabel ?? "Loading more content";
  const { triggerLoadMore, hasNextPage, dataUpdatedTimestamp, isLoadingMore } =
    useSduiLoadMorePagination({
      onLoadMore: onReachedThresholdFromEnd,
      isEnabled: isButtonMode || onReachedThresholdFromEnd != null,
    });
  const resolvedCollectionItemSize =
    parseCollectionItemSize(collectionItemSize) ?? STANDARD_COLLECTION_ITEM_SIZE;
  const initialItemsPerRow =
    items?.poolLayout?.columnCount ??
    resolveCollectionColumnCount(resolvedCollectionItemSize, undefined);
  const [itemsPerRow, setItemsPerRow] = useState(initialItemsPerRow);
  const collectionItems = useMemo(() => {
    if (!items) return undefined;

    const configs = capCollectionItemConfigs(
      items.configs,
      items.poolLayout?.columnCount ?? itemsPerRow,
      maxNumRows,
      items.poolLayout,
    );
    return configs === items.configs ? items : { ...items, configs };
  }, [items, itemsPerRow, maxNumRows]);
  const { itemsContainerRef, itemConfigs, renderItem } = useSduiCollectionItems({
    analyticsContext,
    items: collectionItems,
    collectionComponentType: COLLECTION_COMPONENT_TYPE,
    itemsPerRowOverride: items?.poolLayout?.columnCount ?? itemsPerRow,
    impressionEventName,
    skipItemImpressionsLog,
    startRowNumber,
  });

  const resolvedHeader = headerComponent ? expandManagedList(headerComponent) : null;
  if (
    itemConfigs.length === 0 &&
    Children.count(resolvedHeader) === 0 &&
    !hasNextPage &&
    !isLoadingMore
  ) {
    return null;
  }

  return (
    <div data-testid="sdui-collection-grid-wrapper-v2">
      <SduiCollectionGridV2
        items={collectionItems}
        itemsContainerRef={itemsContainerRef}
        itemConfigs={itemConfigs}
        renderItem={renderItem}
        headerComponent={resolvedHeader}
        gapBetweenHeaderAndItems={LARGE_GAP}
        collectionItemSize={resolvedCollectionItemSize}
        itemHeightFromWidth={itemHeightFromWidth}
        maxNumRows={maxNumRows}
        rowGap={rowGap}
        onItemsPerRowChange={setItemsPerRow}
      />
      {isButtonMode && (
        <VisuallyHidden role="status">{isLoadingMore ? loadingAriaLabel : ""}</VisuallyHidden>
      )}
      {isLoadingMore && !isButtonMode && <Loading ariaLabel={loadingAriaLabel} />}
      {isButtonMode && hasNextPage ? (
        <div {...buildLoadMoreButtonStyles({ gapBeforeLoadMoreButton })}>
          {renderSduiNestedChild(loadMoreButtonComponent, { isLoading: isLoadingMore })}
        </div>
      ) : null}
      {!isButtonMode && hasNextPage ? (
        <LoadMoreSentinel
          onLoadMore={triggerLoadMore}
          dataUpdatedTimestamp={dataUpdatedTimestamp}
        />
      ) : null}
    </div>
  );
}

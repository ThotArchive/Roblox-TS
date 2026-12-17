import React, { useCallback, useContext, useRef } from "react";
import { sendEvent } from "@rbx/core-scripts/event-stream";
import { TranslateFunction } from "@rbx/core-scripts/react";
import { PageContext } from "../../common/types/pageContext";
import { getSessionInfoTypeFromPageContext } from "../../common/utils/parsingUtils";
import eventStreamConstants, {
  EventStreamMetadata,
  getEventContext,
} from "../../common/constants/eventStreamConstants";
import { TExploreApiSearchPillsSort, TQueryData } from "../../common/types/bedev2Types";
import SearchPill from "./SearchPill";
import SearchLandingPageSessionContext from "../SearchLandingPageSessionContext";
import GameCarouselContainerHeaderBase from "../../common/components/GameCarouselContainerHeaderBase";
import type HomeSortHeader from "../../common/components/HomeSortHeader";
import VariableItemWidthCarousel from "../../common/components/VariableItemWidthCarousel";
import useSearchPillCarouselImpressionTracker from "../hooks/useSearchPillCarouselImpressionTracker";
import { PersonalizedRecommendationsMenu } from "../../personalizedRecommendations/PersonalizedRecommendationsMenu";

type TSearchPillCarouselProps = {
  sort: TExploreApiSearchPillsSort;
  positionId: number;
  isNewScrollArrowsEnabled?: boolean;
  isNewSortHeaderEnabled?: boolean;
  NewSortHeader?: typeof HomeSortHeader;
  translate: TranslateFunction;
};

const getKey = (queryData: TQueryData, index: number): string => {
  return `${queryData.query}-${index}`;
};

const SearchPillCarousel = ({
  sort,
  positionId,
  isNewScrollArrowsEnabled,
  isNewSortHeaderEnabled,
  NewSortHeader,
  translate,
}: TSearchPillCarouselProps): React.JSX.Element => {
  const sessionInfo = useContext(SearchLandingPageSessionContext);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const page = PageContext.SearchLandingPage;

  useSearchPillCarouselImpressionTracker(
    containerRef,
    sort.queries,
    sort.sortId,
    positionId,
    sort.topicLayoutData?.componentType,
    sessionInfo,
    page,
  );

  const onPillClick = useCallback(
    (query: string, index: number) => {
      const sessionInfoType = getSessionInfoTypeFromPageContext(page);
      const componentType = sort.topicLayoutData?.componentType;

      // Note: indices are incremented to match Universal App (1-indexed)
      const [eventConfig, eventParams] = eventStreamConstants.querySuggestionClicked({
        [EventStreamMetadata.Pos]: index + 1,
        [EventStreamMetadata.QueryText]: query,
        [EventStreamMetadata.ComponentType]: componentType,
        [EventStreamMetadata.SortPos]: positionId + 1,
        [EventStreamMetadata.SortId]: sort.sortId,
        [EventStreamMetadata.Context]: getEventContext(page),
        ...(sessionInfoType && sessionInfo && { [sessionInfoType]: sessionInfo }),
      });
      sendEvent(eventConfig, eventParams);
    },
    [positionId, sessionInfo, sort.topicLayoutData?.componentType, sort.sortId, page],
  );

  const renderItem = useCallback(
    (queryData: TQueryData, index: number) => {
      return <SearchPill queryText={queryData.query} index={index} onClick={onPillClick} />;
    },
    [onPillClick],
  );

  // The server owns visibility: it sends the surface key only to viewers who may see the menu.
  const personalizedRecommendationsSurfaceKey =
    sort.topicLayoutData?.personalizedRecommendationsSurfaceKey?.trim();

  const headerComponent = (
    <GameCarouselContainerHeaderBase
      sortTitle={sort.topic}
      isNewSortHeaderEnabled={isNewSortHeaderEnabled}
      NewSortHeader={NewSortHeader}
      hideSeeAll
      titleContainerClassName="padding-bottom-small"
      seeAllLink={undefined}
      subtitleLink={undefined}
      shouldShowSeparateSubtitleLink={false}
      isSortLinkOverrideEnabled={false}
      shouldShowSponsoredTooltip={false}
      translate={translate}
      trailingComponent={
        sort.topic?.trim() && personalizedRecommendationsSurfaceKey ? (
          <PersonalizedRecommendationsMenu
            surfaceKey={personalizedRecommendationsSurfaceKey}
            // The search landing page hides when the search input blurs.
            keepFocusOnOpen
          />
        ) : undefined
      }
    />
  );

  return (
    <VariableItemWidthCarousel
      items={sort.queries}
      renderItem={renderItem}
      getKey={getKey}
      itemGapClassName="gap-small"
      containerClassName="search-pill-carousel-container padding-bottom-large"
      isNewScrollArrowsEnabled={isNewScrollArrowsEnabled}
      headerComponent={headerComponent}
      itemsContainerRef={containerRef}
    />
  );
};

export default SearchPillCarousel;

import { Fragment, ReactNode } from "react";
import { ValueOf } from "@rbx/core-lib";
import { Tooltip, StatusIndicator, TooltipTrigger } from "@rbx/foundation-ui";
import { formatNumber, truncNumber } from "@rbx/core-scripts/format/number";
import layoutConstant from "../../constants/layoutConstants";
import RobuxBadgeType from "../../constants/robuxBadgeConstants";
import NavIcon from "../NavIcon";
import useNumberLocale from "../../hooks/useNumberLocale";

const robuxTruncThreshold = 10000;

const renderErrorTooltip = (robuxError: string, icon: ReactNode) => (
  <Tooltip position="bottom-center" title={robuxError}>
    <TooltipTrigger asChild>
      <div className="inline-flex items-center">{icon}</div>
    </TooltipTrigger>
  </Tooltip>
);

export default function BuyRobuxIcon({
  robuxAmount,
  isGetCurrencyCallDone,
  robuxError,
  creditDisplayConfig,
  robuxBadgeType,
}: {
  robuxAmount: number;
  robuxError?: string;
  isGetCurrencyCallDone: boolean;
  creditDisplayConfig: string;
  robuxBadgeType?: ValueOf<typeof RobuxBadgeType>;
}) {
  const locale = useNumberLocale();
  const robuxAmountValue = robuxError
    ? layoutConstant.robuxOnEconomySystemOutage
    : robuxAmount < robuxTruncThreshold
      ? formatNumber(robuxAmount, locale)
      : truncNumber(robuxAmount, robuxTruncThreshold);

  const icon = (
    <Fragment>
      <div className="relative">
        <NavIcon name="icon-regular-robux" size="XLarge" id="nav-robux" />
        {robuxBadgeType && (
          <div className="absolute top-[0] right-[0] radius-circle [outline:2px_solid_var(--color-surface-100)]">
            <StatusIndicator />
          </div>
        )}
      </div>
      {creditDisplayConfig !== layoutConstant.creditDisplayConfigVariants.hideCreditAndRobux && (
        <span className="rbx-text-navbar-right text-header" id="nav-robux-amount">
          {isGetCurrencyCallDone && robuxAmountValue}
        </span>
      )}
    </Fragment>
  );

  return (
    <span id="nav-robux-icon" className="nav-robux-icon rbx-menu-item">
      {robuxError ? renderErrorTooltip(robuxError, icon) : icon}
    </span>
  );
}

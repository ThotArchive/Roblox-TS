import { useMemo } from "react";
import type { TranslateFunction } from "@rbx/core-scripts/react";
import { mergeTranslators, useTranslations } from "@rbx/www-common/i18n";
import { appDownloadNamespaces } from "./constants";

/**
 * The merged `translate` app-download's components take, read from the nearest `use-intl` provider,
 * which must include `appDownloadNamespaces`. Feature.DownloadLanding wins over Common.VisitGame,
 * like the legacy merged map.
 */
export const useAppDownloadTranslate = (): TranslateFunction => {
  const [downloadLanding, visitGame] = appDownloadNamespaces;
  const tDownload = useTranslations(downloadLanding);
  const tVisitGame = useTranslations(visitGame);

  return useMemo(() => mergeTranslators([tDownload, tVisitGame]), [tDownload, tVisitGame]);
};

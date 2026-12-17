import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { window } from "@rbx/core-lib/browser";
import { getItem, setItem } from "@rbx/core-lib/local-storage";
import "@rbx/www-common/global";
import { getNavCapability, useNavCapability, type InboxNameRead } from "../util/navCapabilities";

// privateMessage's .NET entry observes the same per-page query on the shared query client.
const localStorageKey = "left-nav-inbox-name";

// foundation-tailwind's `large` breakpoint, where LeftNavigation shows the rail without the drawer.
const largeViewportQuery = "(min-width: 1141px)";

type LargeViewportQuery = Pick<MediaQueryList, "matches" | "addListener" | "removeListener"> &
  Partial<Pick<MediaQueryList, "addEventListener" | "removeEventListener">>;

const readCachedArms = () => getItem(localStorageKey)?.data ?? {};

const useIsLargeViewport = (): boolean => {
  const [isLarge, setIsLarge] = useState(false);
  useEffect(() => {
    if (window?.matchMedia == null) {
      return undefined;
    }
    const query: LargeViewportQuery = window.matchMedia(largeViewportQuery);
    const onChange = () => {
      setIsLarge(query.matches);
    };
    onChange();
    // Safari < 14: MediaQueryList is not an EventTarget.
    if (query.addEventListener) {
      query.addEventListener("change", onChange);
      return () => {
        query.removeEventListener?.("change", onChange);
      };
    }
    query.addListener(onChange);
    return () => {
      query.removeListener(onChange);
    };
  }, []);
  return isLarge;
};

/**
 * Logs the layer's exposure once the name can be seen: the rail is always shown on a large
 * viewport, the drawer is open, or this is the Messages page, whose heading shows the name. A
 * failed read is control and logs nothing. The host logs at most once per page.
 */
export const useLogInboxNameExposure = (
  read: InboxNameRead | undefined,
  { isDrawerOpen, isMessagesPage }: { isDrawerOpen: boolean; isMessagesPage: boolean },
): void => {
  const isLargeViewport = useIsLargeViewport();
  const shouldLog = read?.ok === true && (isLargeViewport || isDrawerOpen || isMessagesPage);
  useEffect(() => {
    if (shouldLog) {
      // eslint-disable-next-line no-void, @rbx/promises/prefer-query-mutation -- exposure logging, not a data fetch
      void getNavCapability("logInboxNameExposure")?.();
    }
  }, [shouldLog]);
};

/**
 * .NET: starts from this user's last answer, or control, then follows this page's read. Control
 * users therefore never see a change, and a treatment user sees at most one, on the first page.
 * Both surfaces use this page's result, but only a successful read replaces the saved arm.
 */
export const useCachedInboxName = (
  userId: number,
): { isInboxName: boolean; read: InboxNameRead | undefined } => {
  const id = userId.toString();
  const readInboxName = useNavCapability("readInboxName");
  const [cached] = useState(() => readInboxName != null && readCachedArms()[id] === true);
  const { data: read } = useQuery({
    queryKey: [localStorageKey],
    queryFn: async (): Promise<InboxNameRead> => {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- the query runs only when it is set
      const result = await readInboxName!().catch((): InboxNameRead => ({ ok: false }));
      if (result.ok) {
        setItem(localStorageKey, { data: { ...readCachedArms(), [id]: result.isInboxName } });
      }
      return result;
    },
    enabled: readInboxName != null,
    staleTime: Infinity,
  });
  return { isInboxName: read == null ? cached : read.ok && read.isInboxName, read };
};

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { window as browserWindow } from "@rbx/core-lib/browser";
import { generateRandomUuid } from "@rbx/core-lib/uuid";
import { subscribeToUrlChange } from "@rbx/www-common/navigation";
import { SessionInfoType } from "../constants/eventStreamConstants";
import { createHistorySessionStore } from "./historySessionStore";
import { parseQueryString } from "./parsingUtils";

// The shared id is kept on the history entry. history.state survives a reload
// and a Back return, so both keep the same id. A new entry without one gets it
// stamped in by the provider.
const sharedSessionHistory = createHistorySessionStore("sharedSession");

type PageSessionOptions = {
  persistInHistory?: boolean;
};

type TPageSessionContext = {
  sessionId: string;
  rotateSessionId: () => string;
};

function stampSharedSession(sessionId: string): void {
  if (sessionId === "" || sharedSessionHistory.read()?.sharedSessionId === sessionId) {
    return;
  }

  sharedSessionHistory.save({ sharedSessionId: sessionId });
}

export const PageSessionContext = createContext<TPageSessionContext>({
  sessionId: "",
  rotateSessionId: () => "",
});

export const PageSessionProvider: React.FC<{
  fallbackSessionId?: string;
  persistInHistory?: boolean;
}> = ({ children, fallbackSessionId, persistInHistory = false }) => {
  const paramString = browserWindow?.location?.href?.split("?")[1];
  const urlParams = paramString && parseQueryString(paramString);
  const urlSessionId =
    urlParams &&
    (urlParams.discoverPageSessionInfo ||
      urlParams.homePageSessionInfo ||
      urlParams.spotlightPageSessionInfo ||
      urlParams.preAuthLandingPageSessionInfo ||
      urlParams[SessionInfoType.OmniSearchSessionInfo]);
  const [session, setSession] = useState(() => {
    if (urlSessionId && typeof urlSessionId === "string") {
      return urlSessionId;
    }
    if (fallbackSessionId) {
      return fallbackSessionId;
    }
    if (persistInHistory) {
      const saved = sharedSessionHistory.read()?.sharedSessionId;
      if (saved) {
        return saved;
      }
    }
    return generateRandomUuid();
  });
  useEffect(() => {
    if (!persistInHistory) {
      return undefined;
    }

    // history v4 replace/push writes a fresh { key, state } and drops this id.
    // Stamp it onto an entry that has none. An entry that already has a
    // different id is one the user returned to, so the page adopts that id.
    stampSharedSession(session);
    return subscribeToUrlChange(() => {
      const saved = sharedSessionHistory.read()?.sharedSessionId;
      if (saved === undefined) {
        stampSharedSession(session);
        return;
      }
      if (saved !== session) {
        setSession(saved);
      }
    });
  }, [persistInHistory, session]);
  const rotateSessionId = useCallback(() => {
    const newId = generateRandomUuid();
    setSession(newId);
    return newId;
  }, []);
  const value = useMemo(() => {
    return {
      sessionId: session,
      rotateSessionId,
    };
  }, [session, rotateSessionId]);
  return <PageSessionContext.Provider value={value}>{children}</PageSessionContext.Provider>;
};

type WithPageSession = <P>(
  WrappedComponent: React.FC<P>,
  options?: PageSessionOptions,
) => React.FC<P>;

export const withPageSession: WithPageSession = <P,>(
  Component: React.FC<P>,
  options?: PageSessionOptions,
) => {
  const WrappedComponent = (props: React.PropsWithChildren<P>) => {
    return (
      <PageSessionProvider persistInHistory={options?.persistInHistory}>
        <Component {...props} />
      </PageSessionProvider>
    );
  };

  return WrappedComponent;
};

export const usePageSession = (): string => {
  return useContext(PageSessionContext).sessionId;
};

export const useRotatePageSession = (): (() => string) => {
  return useContext(PageSessionContext).rotateSessionId;
};

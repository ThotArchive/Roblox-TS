import { useCallback, useEffect, useMemo, useState } from "react";
import { getCurrentUser } from "@rbx/www-common/user/client";
import { getItem, setItem } from "@rbx/core-lib/local-storage";
import { getQueryParam } from "@rbx/core-scripts/util/url";
import { createPaymentSession, getPaymentSession, PaymentSession } from "./paymentSessionService";

const PAYMENT_SESSION_LOCAL_STORAGE_KEY_V2 =
  `paymentSession-${getCurrentUser()?.id ?? "loggedout"}` as const;
export const PAYMENT_SESSION_ID_URL_PARAM = "paymentSessionId";

export type UsePaymentSessionResult = {
  paymentSession: PaymentSession | undefined;
  // True when the session was created on this page by POSTing /payment-sessions (cold start,
  // a URL session that could not be read, or an expired-session refresh). Hook instances on the
  // page share that session. False when it came from a URL param (GET) or a valid cached entry.
  wasCreatedByCurrentClient: boolean;
};

const isExpired = (paymentSession: PaymentSession) =>
  new Date(paymentSession.expiresAt) < new Date();

const getUrlPaymentSessionId = () =>
  getQueryParam(PAYMENT_SESSION_ID_URL_PARAM)?.toString() || undefined;

type PageSessionCreation = {
  request: Promise<PaymentSession | undefined>;
  settled: boolean;
  session?: PaymentSession;
};

// Every hook instance on the page joins one creation. Otherwise each instance, and each remount of
// components that are redefined on render, would create its own session.
let pageSessionCreation: PageSessionCreation | undefined;

const shouldReplace = (creation: PageSessionCreation) =>
  creation.settled && (!creation.session || isExpired(creation.session));

// Decides synchronously whether to replace, so every caller that arrives after a failure or expiry
// joins the same replacement.
const createPageSession = (): Promise<PaymentSession | undefined> => {
  if (!pageSessionCreation || shouldReplace(pageSessionCreation)) {
    const creation: PageSessionCreation = {
      request: createPaymentSession().then(data => {
        creation.settled = true;
        creation.session = data?.paymentSession;
        return creation.session;
      }),
      settled: false,
    };
    pageSessionCreation = creation;
  }

  return pageSessionCreation.request;
};

// Instances that mount while the URL session is being fetched join that request.
let pendingUrlFetch: { id: string; request: Promise<PaymentSession | undefined> } | undefined;

const fetchUrlSession = (paymentSessionId: string): Promise<PaymentSession | undefined> => {
  if (pendingUrlFetch?.id !== paymentSessionId) {
    const request = getPaymentSession(paymentSessionId).then(data => {
      if (pendingUrlFetch?.request === request) {
        pendingUrlFetch = undefined;
      }
      return data?.paymentSession;
    });
    pendingUrlFetch = { id: paymentSessionId, request };
  }

  return pendingUrlFetch.request;
};

// The session this page load settled on. Instances that mount later, including components that
// remount on every render, start with it instead of starting empty and requesting it again.
let pageSession: { session: PaymentSession; wasCreated: boolean } | undefined;

const getInitialPaymentSession = (
  createNewSession: boolean,
): { session: PaymentSession | undefined; wasCreated: boolean } => {
  if (pageSession) {
    return pageSession;
  }

  // @ts-expect-error -- This per-user key is generated dynamically and is not declared in LocalStorageRegistry.
  const stored = (getItem(PAYMENT_SESSION_LOCAL_STORAGE_KEY_V2) ?? undefined) as
    | PaymentSession
    | undefined;
  const urlPaymentSessionId = getUrlPaymentSessionId();
  if (urlPaymentSessionId) {
    // Pages that hand over a session also store it, so a stored session with the URL's id is the
    // handed-over one and needs no request. Any other stored session can belong to a page opened
    // elsewhere (app webviews share one localStorage).
    if (stored?.id === urlPaymentSessionId) {
      pageSession = { session: stored, wasCreated: false };
      return pageSession;
    }

    return { session: undefined, wasCreated: false };
  }

  return { session: createNewSession ? undefined : stored, wasCreated: false };
};

/**
 * Resolves the payment session for the page: one this page load already resolved, then the
 * `paymentSessionId` URL param, then (unless `createNewSession`) the stored session, then a
 * session created for the page.
 */
export function usePaymentSessionWithCreationInfo(
  createNewSession = false,
): UsePaymentSessionResult {
  const [initial] = useState(() => getInitialPaymentSession(createNewSession));
  const [paymentSession, setPaymentSession] = useState(initial.session);
  const [wasCreatedByCurrentClient, setWasCreatedByCurrentClient] = useState(initial.wasCreated);

  const fetchPaymentSession = useCallback(async (paymentSessionId?: string) => {
    let session = paymentSessionId ? await fetchUrlSession(paymentSessionId) : undefined;
    const wasCreated = !session;
    if (wasCreated) {
      setWasCreatedByCurrentClient(true);
      session = await createPageSession();
    }
    if (!session) {
      return;
    }

    pageSession = { session, wasCreated };
    // @ts-expect-error -- This per-user key is generated dynamically and is not declared in LocalStorageRegistry.
    setItem(PAYMENT_SESSION_LOCAL_STORAGE_KEY_V2, session);
    setPaymentSession(session);
  }, []);

  useEffect(() => {
    if (paymentSession) {
      if (isExpired(paymentSession)) {
        // eslint-disable-next-line no-void
        void fetchPaymentSession();
      }

      return;
    }

    // eslint-disable-next-line no-void
    void fetchPaymentSession(getUrlPaymentSessionId());
  }, [fetchPaymentSession, paymentSession]);

  return useMemo(
    () => ({ paymentSession, wasCreatedByCurrentClient }),
    [paymentSession, wasCreatedByCurrentClient],
  );
}

export function usePaymentSession(createNewSession = false): PaymentSession | undefined {
  return usePaymentSessionWithCreationInfo(createNewSession).paymentSession;
}

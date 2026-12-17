import { window } from "@rbx/core-lib/browser";

/**
 * Sends chat's eventstream events. On .NET it calls the page's `Roblox.EventStream` global. Next.js
 * doesn't have that global, so www-nextjs's ChatClient passes in its own sender with
 * `setChatEventSender` before chat renders.
 */
export type TChatEventProperties = Record<string, string | number | boolean | undefined>;

export type TChatEventSender = (
  eventName: string,
  context: string,
  additionalProperties: TChatEventProperties,
  targetType?: number,
) => void;

export const targetTypes = {
  DEFAULT: 0,
  WWW: 1,
  STUDIO: 2,
  DIAGNOSTIC: 3,
} as const;

// The parts of the .NET page's EventStream global that chat uses. It isn't in chat's window types.
type TEventStreamGlobal = {
  SendEventWithTarget?: (
    eventName: string,
    context: string,
    additionalProperties: TChatEventProperties,
    targetType: number,
  ) => void;
  TargetTypes?: Record<string, number>;
};

const getEventStreamGlobal = (): TEventStreamGlobal | undefined =>
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- runtime-only Roblox global not on the typed surface
  (window as unknown as { Roblox?: { EventStream?: TEventStreamGlobal } } | undefined)?.Roblox
    ?.EventStream;

// Sends to WWW when the target type is missing or unknown, as core-scripts' sendEventWithTarget does.
const sendViaEventStreamGlobal: TChatEventSender = (
  eventName,
  context,
  additionalProperties,
  targetType,
) => {
  const eventStream = getEventStreamGlobal();
  if (eventStream?.SendEventWithTarget == null) {
    return;
  }
  const knownTargetTypes: Record<string, number> = { ...targetTypes, ...eventStream.TargetTypes };
  const validatedTargetType =
    targetType != null && Object.values(knownTargetTypes).includes(targetType)
      ? targetType
      : (knownTargetTypes.WWW ?? targetTypes.WWW);
  eventStream.SendEventWithTarget(eventName, context, additionalProperties, validatedTargetType);
};

let sender: TChatEventSender = sendViaEventStreamGlobal;

/** Sends chat's events through `nextSender` instead of the .NET global. */
export const setChatEventSender = (nextSender: TChatEventSender): void => {
  sender = nextSender;
};

export const sendEventWithTarget: TChatEventSender = (...args) => {
  sender(...args);
};

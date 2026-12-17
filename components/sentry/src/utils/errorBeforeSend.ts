import type { ErrorEvent, EventHint } from "@sentry/browser";

/** The part of Sentry's Dedupe integration used here (its `processEvent`). */
export type Dedupe = { processEvent: (event: ErrorEvent) => ErrorEvent | null };

export type ErrorBeforeSendOptions = {
  isNoiseEvent: (event: ErrorEvent) => boolean;
  /** Counts the event. Best effort: if it throws, the event still goes on. */
  track: (event: ErrorEvent) => void;
  /** Share of error events sent to Sentry, from 0 to 1. */
  sampleRate: number;
  /**
   * Sentry's Dedupe, removed from the default integrations and run here instead, after sampling.
   * As a default integration it runs before beforeSend and remembers events that are then
   * sampled out, so identical repeats would never get their own sampling draw.
   */
  dedupe: Dedupe;
  random?: () => number;
};

/**
 * `beforeSend` for error events: drop noise, count everything else, then sample and dedupe
 * what goes to Sentry. Sentry's own `sampleRate` must be 1, because Sentry drops unsampled
 * errors before any hook runs, and the counter has to see 100% of them.
 */
export const createErrorBeforeSend = ({
  isNoiseEvent,
  track,
  sampleRate,
  dedupe,
  random = Math.random,
}: ErrorBeforeSendOptions) => {
  // Sentry treated a malformed sampleRate (e.g. NaN from an empty meta attribute) as "no
  // sampling" and sent every event; keep that instead of dropping every event.
  const rate = Number.isFinite(sampleRate) ? sampleRate : 1;

  return (event: ErrorEvent, _hint?: EventHint): ErrorEvent | null => {
    if (isNoiseEvent(event)) return null;
    try {
      track(event);
    } catch {
      // Counting is best effort; never let it stop the event reaching Sentry.
    }
    if (random() >= rate) return null;
    return dedupe.processEvent(event);
  };
};

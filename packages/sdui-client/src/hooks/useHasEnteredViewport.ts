import { useEffect, useState, type RefObject } from "react";
import { observeIntersection } from "@rbx/core-lib/element-visibility";

/**
 * Reports whether the element has been on screen at any point since `enabled` became true.
 * Once true it stays true, so scrolling away does not undo work the tile already started.
 *
 * Lets a tile defer a request until the user can actually see it, instead of fetching for every
 * tile in a long, mostly off-screen list.
 *
 * @param scopeKey - Identifies what the element currently shows, such as a universe ID. When it
 * changes, the element must enter the viewport again, so a component reused in place for other
 * content does not inherit the previous content's result.
 */
export function useHasEnteredViewport(
  elementRef: RefObject<Element>,
  enabled: boolean,
  scopeKey = "",
): boolean {
  const [enteredScopeKey, setEnteredScopeKey] = useState<string | undefined>(undefined);
  const hasEntered = enteredScopeKey === scopeKey;
  // Forget a result for other content, so returning to it later has to enter the viewport again.
  if (enteredScopeKey !== undefined && !hasEntered) {
    setEnteredScopeKey(undefined);
  }

  useEffect(() => {
    const element = elementRef.current;
    if (!enabled || hasEntered || !element) {
      return undefined;
    }

    // Setting `enteredScopeKey` re-runs this effect, and its cleanup disconnects the observer.
    return observeIntersection({ elements: [element] }, entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setEnteredScopeKey(scopeKey);
      }
    });
  }, [enabled, hasEntered, scopeKey, elementRef]);

  return hasEntered;
}

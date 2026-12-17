import { useEffect } from "react";
import { debounce } from "../utils/helperUtils";
import { sendScrollEvent } from "../utils/scrollEvent";
import { ScrollDirection } from "../constants/eventStreamConstants";
import { usePageSession } from "../utils/PageSessionContext";

// Pass the same value that scrolls the page back to the top. This hook
// remembers where the page was when it started watching. If the page jumps
// to the top without telling the hook, that jump is logged as a scroll up.
// Passing the value makes the hook start over at the top instead.
export const useVerticalScrollTracker = (currentPage: string, resetKey?: unknown): void => {
  const pageSession = usePageSession();

  useEffect(() => {
    let startingPositionY = window.scrollY;

    const [onScroll, cancelScroll] = debounce(() => {
      if (window.scrollY === startingPositionY) {
        return;
      }

      const headerArea = document.getElementById("header")?.getBoundingClientRect();
      const headerBottom = headerArea?.bottom ?? 0;

      sendScrollEvent({
        distance: window.scrollY - startingPositionY,
        scrollAreaSize: window.innerHeight - headerBottom,
        direction: ScrollDirection.Vertical,
        startingPosition: startingPositionY,
        currentPage,
        pageSession,
      });
      startingPositionY = window.scrollY;
    }, 250);

    window.addEventListener("scroll", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelScroll();
    };
  }, [currentPage, pageSession, resetKey]);
};

export default useVerticalScrollTracker;

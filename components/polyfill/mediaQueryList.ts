type LegacyMediaQueryListPrototype = Pick<MediaQueryList, "addListener" | "removeListener"> &
  Partial<Pick<MediaQueryList, "addEventListener" | "removeEventListener">>;

type ChangeListener = (this: MediaQueryList, event: MediaQueryListEvent) => void;

const isChangeListener = (listener: unknown): listener is ChangeListener =>
  typeof listener === "function";

// Safari < 14: MediaQueryList is not an EventTarget.
export default function applyMediaQueryListPolyfill(): void {
  if (typeof MediaQueryList === "undefined") {
    return;
  }

  const proto: LegacyMediaQueryListPrototype = MediaQueryList.prototype;
  if (proto.addEventListener && proto.removeEventListener) {
    return;
  }

  proto.addEventListener = function addEventListener(
    this: MediaQueryList,
    type: string,
    listener: unknown,
  ): void {
    if (type === "change" && isChangeListener(listener)) {
      this.addListener(listener);
    }
  };

  proto.removeEventListener = function removeEventListener(
    this: MediaQueryList,
    type: string,
    listener: unknown,
  ): void {
    if (type === "change" && isChangeListener(listener)) {
      this.removeListener(listener);
    }
  };
}

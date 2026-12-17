import type { SduiClientHintHandler } from "../types";
import { createBaseRegistry } from "./createBaseRegistry";

export type ClientHintHandlersInput = Record<string, SduiClientHintHandler>;

/**
 * Registry of client hint handlers keyed by the names templates list in
 * `HydrationDataSpec.client_hints`. A hint with no registered handler is skipped.
 */
export interface SduiClientHintHandlerRegistry {
  registerClientHintHandler(name: string, handler: SduiClientHintHandler): void;
  registerClientHintHandlers(handlers: ClientHintHandlersInput): void;
  getClientHintHandler(name: string): SduiClientHintHandler | undefined;
  hasClientHintHandler(name: string): boolean;
  lock(): void;
  isLocked(): boolean;
}

/** Returns a fresh registry per call so each `SduiServices` owns its own map. */
export function createSduiClientHintHandlerRegistry(): SduiClientHintHandlerRegistry {
  const registry = createBaseRegistry<string, SduiClientHintHandler>({
    lockedMessage: "SDUI client hint handler registry is locked",
    parseKey: rawKey => rawKey,
  });

  return {
    registerClientHintHandler(name, handler) {
      registry.register(name, handler);
    },
    registerClientHintHandlers(handlers) {
      registry.registerAll(handlers);
    },
    getClientHintHandler(name) {
      return registry.get(name);
    },
    hasClientHintHandler(name) {
      return registry.has(name);
    },
    lock() {
      registry.lock();
    },
    isLocked() {
      return registry.isLocked();
    },
  };
}

import { reportError, SduiErrorName } from "../errors";
import type { SduiClientHintHandlerRegistry } from "../registry/SduiClientHintHandlerRegistry";
import type {
  SduiApiResponse,
  SduiClientHintContext,
  SduiErrorReporter,
  SduiTemplateStore,
  UiComponentTemplate,
} from "../types";
import { isRecord } from "../utils/typeGuards";

type InputDataSubtree = Record<string, unknown>;

const CLIENT_HINTS_KEY = "clientHints";
const ROBLOX_COMPONENT_KEY = "robloxComponent";

export interface ProcessClientHintsOptions {
  templateStore: SduiTemplateStore;
  handlerRegistry: SduiClientHintHandlerRegistry;
  context: SduiClientHintContext;
  errorReporter: SduiErrorReporter;
}

/**
 * Collects every `clientHints` tag declared in a template's tree, including the trees of the
 * templates it references by `robloxComponent`. `clientHints` only exists on
 * `HydrationDataSpec`, so keying off the two field names finds every spec wherever the schema
 * places one, without listing those paths.
 *
 * Returns true when a `robloxComponent` reference had no template in the store yet.
 */
function collectHintsInTemplateTree(
  node: unknown,
  templateStore: SduiTemplateStore,
  hintsFound: Set<string>,
  visitedComponentNames: Set<string>,
): boolean {
  if (Array.isArray(node)) {
    let unresolved = false;
    for (const value of node) {
      if (collectHintsInTemplateTree(value, templateStore, hintsFound, visitedComponentNames)) {
        unresolved = true;
      }
    }
    return unresolved;
  }
  if (!isRecord(node)) return false;
  let unresolved = false;
  for (const [key, value] of Object.entries(node)) {
    if (key === CLIENT_HINTS_KEY && Array.isArray(value)) {
      for (const hint of value) {
        if (typeof hint === "string") hintsFound.add(hint);
      }
    } else if (key === ROBLOX_COMPONENT_KEY && typeof value === "string" && value !== "") {
      // Templates can reference each other in a cycle, so visit each name once.
      const componentName = value;
      if (!visitedComponentNames.has(componentName)) {
        visitedComponentNames.add(componentName);
        const referencedTemplate = templateStore.getTemplateByRobloxComponent(componentName);
        if (!referencedTemplate) {
          // A later response may deliver this template. Don't cache a scan that missed it.
          unresolved = true;
        } else if (
          collectHintsInTemplateTree(
            referencedTemplate,
            templateStore,
            hintsFound,
            visitedComponentNames,
          )
        ) {
          unresolved = true;
        }
      }
    } else if (typeof value === "object" && value !== null) {
      if (collectHintsInTemplateTree(value, templateStore, hintsFound, visitedComponentNames)) {
        unresolved = true;
      }
    }
  }
  return unresolved;
}

// Cached only once every referenced template resolved. A missing reference is retried on the next
// response, which is how a load-more page can introduce the template a carousel points at.
const hintsByTemplate = new WeakMap<UiComponentTemplate, ReadonlySet<string>>();

function getHintsInTemplateTree(
  template: UiComponentTemplate,
  templateStore: SduiTemplateStore,
): ReadonlySet<string> {
  const cached = hintsByTemplate.get(template);
  if (cached) return cached;
  const hints = new Set<string>();
  const unresolved = collectHintsInTemplateTree(template, templateStore, hints, new Set());
  if (!unresolved) hintsByTemplate.set(template, hints);
  return hints;
}

function addSubtreeForHint(
  subtreesByHint: Map<string, InputDataSubtree[]>,
  hint: string,
  subtree: InputDataSubtree,
): void {
  const subtrees = subtreesByHint.get(hint);
  if (subtrees) {
    subtrees.push(subtree);
  } else {
    subtreesByHint.set(hint, [subtree]);
  }
}

/**
 * Walks one page entry's input data, attributing each hint to the row that asked for it. A row
 * is any node naming its own `robloxComponent` (Charts sends one feed entry whose rows each name
 * a carousel); those templates are unreachable from the parent's tree. Attributing to the row
 * rather than the whole entry keeps a mixed feed from prewarming icons for rows that don't show
 * them.
 */
function attributeHintsInInputData(
  node: unknown,
  templateStore: SduiTemplateStore,
  hasHandler: (hint: string) => boolean,
  hintsAttributedAbove: ReadonlySet<string>,
  subtreesByHint: Map<string, InputDataSubtree[]>,
): void {
  if (Array.isArray(node)) {
    for (const value of node) {
      attributeHintsInInputData(
        value,
        templateStore,
        hasHandler,
        hintsAttributedAbove,
        subtreesByHint,
      );
    }
    return;
  }
  if (!isRecord(node)) return;

  // Copied before the first change so a sibling row does not inherit this row's hints.
  let hintsAttributedThroughHere: Set<string> | undefined;
  const robloxComponent = node[ROBLOX_COMPONENT_KEY];
  const rowTemplate =
    typeof robloxComponent === "string" && robloxComponent !== ""
      ? templateStore.getTemplateByRobloxComponent(robloxComponent)
      : undefined;
  if (rowTemplate) {
    for (const hint of getHintsInTemplateTree(rowTemplate, templateStore)) {
      // An enclosing subtree already covers this one; attributing again would hand the
      // handler the same data twice.
      if (hasHandler(hint) && !(hintsAttributedThroughHere ?? hintsAttributedAbove).has(hint)) {
        hintsAttributedThroughHere ??= new Set(hintsAttributedAbove);
        hintsAttributedThroughHere.add(hint);
        addSubtreeForHint(subtreesByHint, hint, node);
      }
    }
  }
  const hintsForChildren = hintsAttributedThroughHere ?? hintsAttributedAbove;

  // Descend either way: a row can hold a nested feed, and the levels between rows name nothing.
  for (const value of Object.values(node)) {
    if (typeof value === "object" && value !== null) {
      attributeHintsInInputData(value, templateStore, hasHandler, hintsForChildren, subtreesByHint);
    }
  }
}

function reportHintFailure(
  message: string,
  error: unknown,
  options: ProcessClientHintsOptions,
  hint?: string,
): void {
  reportError(
    SduiErrorName.FailedToProcessClientHints,
    `${message}: ${error instanceof Error ? error.message : String(error)}`,
    options.context.pageContext,
    hint === undefined ? undefined : { name: hint },
    options.errorReporter,
  );
}

/**
 * Runs the client-side work a response's templates ask for through their hydration sources'
 * `clientHints`. The hint on the template is the opt-in, so a backend can turn a behavior on for
 * a surface without a client change. Each handler is called once with every subtree that asked
 * for its hint, so it can batch the response's work. A hint with no registered handler is
 * ignored, which lets a backend ship a hint ahead of the client that implements it.
 *
 * Hints only run on a page whose services pass `clientHintHandlerRegistry` to
 * `createSduiServices`. Today only Charts does, so a template hint on any other page (home,
 * search, landing) is ignored until that page is wired.
 */
export function processClientHints(
  response: SduiApiResponse,
  options: ProcessClientHintsOptions,
): void {
  const { templateStore, handlerRegistry, context } = options;
  const hasHandler = (hint: string) => handlerRegistry.hasClientHintHandler(hint);

  const subtreesByHint = new Map<string, InputDataSubtree[]>();
  try {
    // Most responses have no hint we handle. Check the templates first — those scans are cached —
    // and skip walking the input data, which grows with the payload, when there is nothing to do.
    const { templateById, templateIdByRobloxComponent } = templateStore.snapshot();
    let storeHasHandledHint = false;
    for (const templateId of templateIdByRobloxComponent.values()) {
      const template = templateById.get(templateId);
      if (!template) continue;
      for (const hint of getHintsInTemplateTree(template, templateStore)) {
        if (hasHandler(hint)) {
          storeHasHandledHint = true;
          break;
        }
      }
      if (storeHasHandledHint) break;
    }
    if (!storeHasHandledHint) return;

    for (const { pageEntry, inputData } of response.pageEntries) {
      // The entry's own component covers all of its data; a component its rows name covers only
      // that row. This follows the Lua processClientHints implementation, including attributing an
      // entry's hints through its template's default references, so a mixed feed can over-prewarm.
      const hintsAttributedToEntry = new Set<string>();
      const entryTemplate = pageEntry.robloxComponent
        ? templateStore.getTemplateByRobloxComponent(pageEntry.robloxComponent)
        : undefined;
      if (entryTemplate) {
        for (const hint of getHintsInTemplateTree(entryTemplate, templateStore)) {
          if (hasHandler(hint)) {
            hintsAttributedToEntry.add(hint);
            addSubtreeForHint(subtreesByHint, hint, inputData);
          }
        }
      }
      attributeHintsInInputData(
        inputData,
        templateStore,
        hasHandler,
        hintsAttributedToEntry,
        subtreesByHint,
      );
    }
  } catch (error) {
    reportHintFailure("Failed to attribute client hints", error, options);
    return;
  }

  for (const [hint, subtrees] of subtreesByHint) {
    const handler = handlerRegistry.getClientHintHandler(hint);
    if (!handler) continue;
    try {
      handler(subtrees, context);
    } catch (error) {
      reportHintFailure(`Client hint handler "${hint}" failed`, error, options, hint);
    }
  }
}

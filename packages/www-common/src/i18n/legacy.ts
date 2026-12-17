/**
 * Localization-service strings are written for the legacy `Roblox.TranslationResourceProvider`,
 * whose formatter (intl-messageformat 1.x, vendored in `@rbx/core-scripts`) treats `'` as plain
 * text and only knows `\` escapes. `use-intl` reads them as ICU MessageFormat, where `'` before
 * `{` quotes it and `<tag>` is rich text. `toIcuMessage` rewrites a legacy string into the ICU
 * message that renders what the legacy formatter rendered.
 */

import { parseInt } from "@rbx/core-lib/number";

type Element =
  | { type: "text"; value: string }
  | { type: "pound" }
  | { type: "argument"; id: string; format?: string; offset?: string; options?: Option[] };

type Option = { selector: string; elements: Element[] };

const isWhitespace = (char: string) => " \t\n\r".includes(char) && char !== "";
const isArgumentChar = (char: string) => char !== "" && !" \t\n\r,.+={}#".includes(char);
const isTextChar = (char: string) => {
  const code = char.charCodeAt(0);
  return char !== "" && code > 0x1f && code !== 0x7f && !" {}\\".includes(char);
};
const isDigit = (char: string) => char >= "0" && char <= "9";
const HEX = /^[0-9a-f]{4}$/i;
const SIMPLE_FORMATS = ["number", "date", "time"];
const PLURAL_FORMATS = ["plural", "selectordinal"];

/**
 * Mirrors the PEG grammar in `@rbx/core-scripts/src/intl/vendors/parser.js`. Each rule returns
 * `null` on a syntax error.
 */
class LegacyParser {
  private position = 0;

  constructor(private readonly source: string) {}

  parse(): Element[] | null {
    const elements = this.pattern();
    return elements != null && this.position === this.source.length ? elements : null;
  }

  private peek() {
    return this.source.charAt(this.position);
  }

  private consume(literal: string) {
    if (!this.source.startsWith(literal, this.position)) {
      return false;
    }
    this.position += literal.length;
    return true;
  }

  private whitespace() {
    const start = this.position;
    while (isWhitespace(this.peek())) {
      this.position += 1;
    }
    return this.source.slice(start, this.position);
  }

  private textChar(): string | null {
    const char = this.peek();
    if (char === "\\") {
      const next = this.source.charAt(this.position + 1);
      if (next === "\\" || next === "{" || next === "}") {
        this.position += 2;
        return next;
      }
      if (next === "#") {
        this.position += 2;
        return "\\#";
      }
      const code = next === "u" ? this.source.slice(this.position + 2, this.position + 6) : "";
      const charCode = HEX.test(code) ? parseInt(code, 16) : null;
      if (charCode != null) {
        this.position += 6;
        return String.fromCharCode(charCode);
      }
      return null;
    }
    if (isTextChar(char)) {
      this.position += 1;
      return char;
    }
    return null;
  }

  private chars() {
    let value = "";
    for (let char = this.textChar(); char != null; char = this.textChar()) {
      value += char;
    }
    return value;
  }

  private number(): string | null {
    const start = this.position;
    if (this.peek() === "0") {
      this.position += 1;
    } else {
      while (isDigit(this.peek())) {
        this.position += 1;
      }
    }
    return this.position === start ? null : this.source.slice(start, this.position);
  }

  private options(): Option[] | null {
    const result: Option[] = [];
    for (;;) {
      const start = this.position;
      this.whitespace();
      const selectorStart = this.position;
      let selector = "";
      if (this.consume("=")) {
        const value = this.number();
        if (value == null) {
          this.position = selectorStart;
        } else {
          selector = `=${value}`;
        }
      }
      if (selector === "") {
        selector = this.chars();
      }
      if (selector === "") {
        this.position = start;
        return result.length === 0 ? null : result;
      }
      this.whitespace();
      if (!this.consume("{")) {
        return null;
      }
      this.whitespace();
      const elements = this.pattern();
      this.whitespace();
      if (elements == null || !this.consume("}")) {
        return null;
      }
      result.push({ selector, elements });
    }
  }

  private format(id: string): Element | null {
    const simple = SIMPLE_FORMATS.find(type => this.consume(type));
    if (simple != null) {
      this.whitespace();
      if (!this.consume(",")) {
        return { type: "argument", id, format: simple };
      }
      this.whitespace();
      const style = this.chars();
      return style === "" ? null : { type: "argument", id, format: `${simple}, ${style}` };
    }

    const plural = PLURAL_FORMATS.find(type => this.consume(type));
    const type = plural ?? (this.consume("select") ? "select" : null);
    if (type == null) {
      return null;
    }
    this.whitespace();
    if (!this.consume(",")) {
      return null;
    }
    this.whitespace();
    let offset: string | undefined;
    if (type !== "select" && this.consume("offset:")) {
      this.whitespace();
      const value = this.number();
      if (value == null) {
        return null;
      }
      offset = value;
    }
    const options = this.options();
    return options == null ? null : { type: "argument", id, format: type, offset, options };
  }

  private argument(): Element | null {
    this.consume("{");
    this.whitespace();
    let id: string | null;
    if (isDigit(this.peek())) {
      id = this.number();
    } else {
      const start = this.position;
      while (isArgumentChar(this.peek())) {
        this.position += 1;
      }
      id = this.source.slice(start, this.position);
    }
    if (id == null || id === "") {
      return null;
    }
    this.whitespace();
    let element: Element | null = { type: "argument", id };
    if (this.consume(",")) {
      this.whitespace();
      element = this.format(id);
    }
    this.whitespace();
    return element != null && this.consume("}") ? element : null;
  }

  private pattern(): Element[] | null {
    const elements: Element[] = [];
    for (;;) {
      if (this.peek() === "{") {
        const element = this.argument();
        if (element == null) {
          return null;
        }
        elements.push(element);
        continue;
      }
      let value = "";
      for (;;) {
        const start = this.position;
        const leading = this.whitespace();
        const text = this.chars();
        if (text === "") {
          this.position = start;
          break;
        }
        value += leading + text + this.whitespace();
      }
      if (value === "") {
        value = this.whitespace();
      }
      if (value === "") {
        return elements;
      }
      elements.push({ type: "text", value });
    }
  }
}

/** Splits plural text on the `#` the legacy compiler replaces with the number. */
const withPounds = (elements: Element[]): Element[] =>
  elements.flatMap((element): Element[] => {
    if (element.type !== "text") {
      return [element];
    }
    const parts: Element[] = [];
    let text = "";
    let previousPound = -2;
    for (let index = 0; index < element.value.length; index += 1) {
      const char = element.value.charAt(index);
      const isPound =
        char === "#" &&
        (index === 0 || (element.value[index - 1] !== "\\" && previousPound !== index - 1));
      if (isPound) {
        previousPound = index;
        if (text !== "") {
          parts.push({ type: "text", value: text });
        }
        parts.push({ type: "pound" });
        text = "";
      } else {
        text += char;
      }
    }
    if (text !== "") {
      parts.push({ type: "text", value: text });
    }
    return parts;
  });

/** Writes text that ICU reads back verbatim: every `'` doubled, syntax characters quoted. */
const quoteLiteral = (text: string, inPlural: boolean) => {
  let result = "";
  let quoting = false;
  for (const char of text) {
    if (char === "'") {
      result += "''";
    } else if ("{}<".includes(char) || (inPlural && char === "#")) {
      if (!quoting) {
        result += "'";
        quoting = true;
      }
      result += char;
    } else {
      result += char;
    }
  }
  return quoting ? `${result}'` : result;
};

const print = (elements: Element[], inPlural: boolean): string =>
  (inPlural ? withPounds(elements) : elements)
    .map(element => {
      if (element.type === "text") {
        return quoteLiteral(element.value.replaceAll("\\#", "#"), inPlural);
      }
      if (element.type === "pound") {
        return "#";
      }
      if (element.format == null) {
        return `{${element.id}}`;
      }
      if (element.options == null) {
        return `{${element.id}, ${element.format}}`;
      }
      const plural = element.format !== "select";
      const bySelector = new Map(element.options.map(option => [option.selector, option.elements]));
      const options = Array.from(
        bySelector,
        ([selector, elements]) => `${selector} {${print(elements, plural)}}`,
      ).join(" ");
      const offset = element.offset == null ? "" : `offset:${element.offset} `;
      return `{${element.id}, ${element.format}, ${offset}${options}}`;
    })
    .join("");

/**
 * Converts a legacy translation string into the ICU message `use-intl` renders the same way.
 *
 * A string with no placeholders stays verbatim, since the legacy provider returns it unformatted
 * when no params are passed. So does a string the legacy formatter fails to parse, which it also
 * returns unformatted.
 */
export const toIcuMessage = (legacy: string): string => {
  const elements = new LegacyParser(legacy).parse();
  if (elements == null || elements.every(element => element.type === "text")) {
    return quoteLiteral(legacy, false);
  }
  return print(elements, false);
};

/**
 * Lightweight browser compatibility shims for older iPadOS / iOS Safari (13–15.3).
 * Must be imported before App and screens so module-level calls (e.g. matchMedia)
 * and renders using ES2022 helpers never throw into AppErrorBoundary.
 */

if (typeof Object.hasOwn !== "function") {
  Object.defineProperty(Object, "hasOwn", {
    value: (obj: object, prop: PropertyKey) => Object.prototype.hasOwnProperty.call(obj, prop),
    configurable: true,
    writable: true,
  });
}

if (typeof Array.prototype.at !== "function") {
  Object.defineProperty(Array.prototype, "at", {
    value<T>(this: T[], index: number): T | undefined {
      const len = this.length;
      const k = index < 0 ? len + Math.trunc(index) : Math.trunc(index);
      return k >= 0 && k < len ? this[k] : undefined;
    },
    configurable: true,
    writable: true,
  });
}

if (typeof String.prototype.at !== "function") {
  Object.defineProperty(String.prototype, "at", {
    value(this: string, index: number): string | undefined {
      const len = this.length;
      const k = index < 0 ? len + Math.trunc(index) : Math.trunc(index);
      return k >= 0 && k < len ? this.charAt(k) : undefined;
    },
    configurable: true,
    writable: true,
  });
}

if (typeof String.prototype.replaceAll !== "function") {
  Object.defineProperty(String.prototype, "replaceAll", {
    value(this: string, search: string | RegExp, replace: string | ((substring: string, ...args: unknown[]) => string)): string {
      if (search instanceof RegExp) {
        if (!search.global) throw new TypeError("String.prototype.replaceAll called with a non-global RegExp");
        return this.replace(search, replace as string);
      }
      const str = String(this);
      const needle = String(search);
      if (needle === "") return str;
      if (typeof replace === "function") return str.split(needle).join(replace(needle));
      return str.split(needle).join(String(replace));
    },
    configurable: true,
    writable: true,
  });
}

if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID !== "function" && typeof globalThis.crypto.getRandomValues === "function") {
  Object.defineProperty(globalThis.crypto, "randomUUID", {
    value(): `${string}-${string}-${string}-${string}-${string}` {
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as `${string}-${string}-${string}-${string}-${string}`;
    },
    configurable: true,
    writable: true,
  });
}

if (typeof window !== "undefined" && typeof window.MediaQueryList !== "undefined") {
  const proto = window.MediaQueryList.prototype as MediaQueryList & {
    addListener?: (cb: (e: MediaQueryListEvent) => void) => void;
    removeListener?: (cb: (e: MediaQueryListEvent) => void) => void;
  };
  if (typeof proto.addEventListener !== "function" && typeof proto.addListener === "function") {
    proto.addEventListener = function (_type: string, listener: EventListenerOrEventListenerObject | null) {
      if (typeof listener === "function") this.addListener?.(listener as (e: MediaQueryListEvent) => void);
    };
  }
  if (typeof proto.removeEventListener !== "function" && typeof proto.removeListener === "function") {
    proto.removeEventListener = function (_type: string, listener: EventListenerOrEventListenerObject | null) {
      if (typeof listener === "function") this.removeListener?.(listener as (e: MediaQueryListEvent) => void);
    };
  }
}

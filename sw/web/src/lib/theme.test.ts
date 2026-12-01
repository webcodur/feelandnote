import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_THEME, THEME_BOOT_SCRIPT, THEME_BROWSER_COLOR, THEME_STORAGE_KEY } from "@/constants/theme";
import { applyTheme, readStoredTheme } from "./theme";

function installDom(initialTheme = DEFAULT_THEME, stored?: string) {
  const attrs = new Map<string, string>([["data-theme", initialTheme]]);
  const storage = new Map<string, string>(stored === undefined ? [] : [[THEME_STORAGE_KEY, stored]]);
  let metaColor = THEME_BROWSER_COLOR[initialTheme];
  let dispatched = 0;

  const root = {
    getAttribute: (name: string) => attrs.get(name) ?? null,
    setAttribute: (name: string, value: string) => { attrs.set(name, value); },
    removeAttribute: (name: string) => { attrs.delete(name); },
  };
  const fakeDocument = {
    documentElement: root,
    querySelector: (selector: string) =>
      selector === 'meta[name="theme-color"]'
        ? { setAttribute: (_: string, value: string) => { metaColor = value; } }
        : null,
  };
  const fakeStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
  };
  const fakeWindow = {
    dispatchEvent: () => { dispatched += 1; return true; },
  };

  Object.assign(globalThis, { document: fakeDocument, localStorage: fakeStorage, window: fakeWindow });
  return {
    getThemeAttr: () => attrs.get("data-theme") ?? null,
    getMetaColor: () => metaColor,
    getStored: () => storage.get(THEME_STORAGE_KEY) ?? null,
    getDispatched: () => dispatched,
  };
}

test("default theme is light and unset storage falls back to light", () => {
  assert.equal(DEFAULT_THEME, "light");
  installDom("light");
  assert.equal(readStoredTheme(), "light");

  installDom("light", "invalid");
  assert.equal(readStoredTheme(), "light");

  installDom("light", "dark");
  assert.equal(readStoredTheme(), "dark");
});

test("boot script keeps SSR light for first-time or light users and switches to dark only when stored", () => {
  const unset = installDom("light");
  new Function(THEME_BOOT_SCRIPT)();
  assert.equal(unset.getThemeAttr(), "light");

  const storedLight = installDom("light", "light");
  new Function(THEME_BOOT_SCRIPT)();
  assert.equal(storedLight.getThemeAttr(), "light");

  const storedDark = installDom("light", "dark");
  new Function(THEME_BOOT_SCRIPT)();
  assert.equal(storedDark.getThemeAttr(), "dark");
});

test("applyTheme keeps explicit data-theme attribute for both light and dark", () => {
  const dom = installDom("dark");
  applyTheme("light");
  assert.equal(dom.getThemeAttr(), "light");
  assert.equal(dom.getMetaColor(), THEME_BROWSER_COLOR.light);
  assert.equal(dom.getStored(), null);
  assert.equal(dom.getDispatched(), 0);

  applyTheme("dark", { save: true });
  assert.equal(dom.getThemeAttr(), "dark");
  assert.equal(dom.getMetaColor(), THEME_BROWSER_COLOR.dark);
  assert.equal(dom.getStored(), "dark");
  assert.equal(dom.getDispatched(), 1);

  applyTheme("light", { save: true });
  assert.equal(dom.getThemeAttr(), "light");
  assert.equal(dom.getMetaColor(), THEME_BROWSER_COLOR.light);
  assert.equal(dom.getStored(), "light");
  assert.equal(dom.getDispatched(), 2);
});

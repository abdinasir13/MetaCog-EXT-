import { expect, test } from "vitest";
import manifest from "../../public/manifest.json";

test("the extension uses Manifest V3", () => {
  expect(manifest.manifest_version).toBe(3);
});

test("the extension replaces the new-tab page", () => {
  expect(manifest.chrome_url_overrides).toEqual({ newtab: "newtab.html" });
});

test("the extension requests only the storage, tabs, and webNavigation permissions and no site access", () => {
  expect(manifest.permissions).toEqual(["storage", "tabs", "webNavigation"]);
  expect(manifest).not.toHaveProperty("optional_permissions");
  expect(manifest).not.toHaveProperty("host_permissions");
  expect(manifest).not.toHaveProperty("optional_host_permissions");
  expect(manifest).not.toHaveProperty("content_scripts");
});

test("the extension can't run in private windows", () => {
  expect(manifest.incognito).toBe("not_allowed");
});

test("the extension can only load from and connect to itself, and can run WebAssembly", () => {
  expect(manifest.content_security_policy).toEqual({
    extension_pages: "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'",
  });
});

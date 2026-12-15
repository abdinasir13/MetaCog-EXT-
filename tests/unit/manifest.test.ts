import { expect, test } from "vitest";
import manifest from "../../public/manifest.json";

test("the extension uses Manifest V3", () => {
  expect(manifest.manifest_version).toBe(3);
});

test("the extension replaces the new-tab page", () => {
  expect(manifest.chrome_url_overrides).toEqual({ newtab: "newtab.html" });
});

test("the extension requests no permissions or site access", () => {
  expect(manifest.permissions).toEqual([]);
  expect(manifest).not.toHaveProperty("optional_permissions");
  expect(manifest).not.toHaveProperty("host_permissions");
  expect(manifest).not.toHaveProperty("optional_host_permissions");
  expect(manifest).not.toHaveProperty("content_scripts");
});

test("extension pages can only load from and connect to the extension", () => {
  expect(manifest.content_security_policy).toEqual({
    extension_pages: "default-src 'self'",
  });
});

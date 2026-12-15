import { RuleTester } from "eslint";
import { describe, it } from "vitest";
import { noComments } from "../../lint/no-comments.ts";

RuleTester.describe = describe;
RuleTester.it = it;

new RuleTester().run("no-comments", noComments, {
  valid: ["const address = 'https://example.com';"],
  invalid: [
    { code: "const a = 1; // reason", errors: [{ messageId: "comment" }] },
    { code: "/* const a = 1; */", errors: [{ messageId: "comment" }] },
  ],
});

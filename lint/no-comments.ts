import type { Rule } from "eslint";

export const noComments: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      comment:
        "Remove this comment. Use a clearer name, type, or test name instead.",
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.loc) {
            context.report({ loc: comment.loc, messageId: "comment" });
          }
        }
      },
    };
  },
};

import { nextItem } from "./domain/menu-keys.ts";
import type { NodeMenu } from "./domain/node-menu-items.ts";
import type { TaskChange } from "./domain/task-changes.ts";
import type { Point } from "./domain/layout.ts";

const windowEdge = 8;

export function createNodeMenu(
  dialog: HTMLDialogElement,
  onChoose: (change: TaskChange) => void,
): { open: (menu: NodeMenu, at: Point) => void } {
  const heading = document.createElement("h2");
  heading.id = "node-menu-heading";
  const list = document.createElement("div");
  list.role = "menu";
  list.setAttribute("aria-labelledby", heading.id);
  const empty = document.createElement("p");
  dialog.setAttribute("aria-labelledby", heading.id);
  dialog.replaceChildren(heading, list, empty);

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
  dialog.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const items = [...list.querySelectorAll("button")];
    const next = nextItem(
      items.map(({ textContent }) => textContent),
      items.findIndex((item) => item === document.activeElement),
      event.key,
    );
    if (next === undefined) return;
    event.preventDefault();
    items[next].focus();
  });

  return {
    open({ heading: text, items, whenEmpty }, at) {
      heading.textContent = text;
      empty.textContent = items.length === 0 ? whenEmpty : "";
      list.replaceChildren(
        ...items.flatMap(({ label, change }) => {
          const button = document.createElement("button");
          button.role = "menuitem";
          button.tabIndex = -1;
          button.textContent = label;
          button.addEventListener("pointermove", () => {
            button.focus();
          });
          button.addEventListener("click", () => {
            dialog.close();
            onChoose(change);
          });
          const startsTask = change.how === "moved" && "newTaskId" in change.to;
          return startsTask ? [button, document.createElement("hr")] : [button];
        }),
      );
      dialog.showModal();
      const { width, height } = dialog.getBoundingClientRect();
      const left = Math.min(at.x, innerWidth - width - windowEdge);
      const top = Math.min(at.y, innerHeight - height - windowEdge);
      dialog.style.left = `${String(Math.max(windowEdge, left))}px`;
      dialog.style.top = `${String(Math.max(windowEdge, top))}px`;
      list.querySelector("button")?.focus();
    },
  };
}

export type GraphMessage = {
  about: "no open tabs" | "can't group";
  text: string;
};

export function graphMessage(
  nodeCount: number,
  canGroup: boolean,
): GraphMessage | undefined {
  if (nodeCount === 0) {
    return {
      about: "no open tabs",
      text: "You have no other tabs open. When you open one, it appears here.",
    };
  }
  if (!canGroup) {
    return {
      about: "can't group",
      text: "MetaCog can't group new tabs into tasks, because its on-device model isn't working. Your open tabs are all still here. To try again, restart your browser. If this message comes back, reinstall MetaCog. Reinstalling deletes your saved tasks.",
    };
  }
  return undefined;
}

export function nextItem(
  labels: readonly string[],
  focused: number,
  key: string,
): number | undefined {
  if (labels.length === 0) return undefined;
  switch (key) {
    case "ArrowDown":
      return (focused + 1) % labels.length;
    case "ArrowUp":
      return (Math.max(focused, 0) + labels.length - 1) % labels.length;
    case "Home":
      return 0;
    case "End":
      return labels.length - 1;
  }
  const isCharacter = key.length === 1 && key !== " ";
  if (!isCharacter) return undefined;
  return labels
    .map((_, step) => (focused + 1 + step) % labels.length)
    .find((item) => labels[item].toLowerCase().startsWith(key.toLowerCase()));
}

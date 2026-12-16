const longestDrawnTitle = 500;

export function fitTitle(
  title: string,
  width: number,
  measure: (text: string) => number,
): string {
  const characters = Array.from(title.slice(0, longestDrawnTitle));
  const whole = characters.join("");
  if (measure(whole) <= width) return whole;

  let fits = 0;
  let tooLong = characters.length;
  while (tooLong - fits > 1) {
    const middle = Math.floor((fits + tooLong) / 2);
    if (measure(shorten(characters, middle)) <= width) fits = middle;
    else tooLong = middle;
  }
  return fits === 0 ? "" : shorten(characters, fits);
}

function shorten(characters: readonly string[], length: number): string {
  return `${characters.slice(0, length).join("").trimEnd()}…`;
}

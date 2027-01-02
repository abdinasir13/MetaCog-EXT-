export function alikePairs(similarities: Partial<Record<string, number>>) {
  return (a: number, b: number): number => {
    const pair = [a, b].toSorted((one, other) => one - other).join();
    const alike = similarities[pair];
    if (alike === undefined) throw new Error(`Say how alike ${pair} are`);
    return alike;
  };
}

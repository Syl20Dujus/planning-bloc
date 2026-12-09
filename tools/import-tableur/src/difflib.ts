/**
 * Port de `difflib.SequenceMatcher.ratio` et `difflib.get_close_matches` (Python), sans éléments ignorés :
 * suffisant pour des noms courts (l'« autojunk » de Python ne joue qu'à partir de 200 caractères).
 */

function longestMatch(a: string, b: string, alo: number, ahi: number, blo: number, bhi: number) {
  const b2j = new Map<string, number[]>();
  for (let j = 0; j < b.length; j++) {
    const ch = b[j] as string;
    const l = b2j.get(ch);
    if (l) l.push(j);
    else b2j.set(ch, [j]);
  }
  let besti = alo;
  let bestj = blo;
  let bestsize = 0;
  let j2len = new Map<number, number>();
  for (let i = alo; i < ahi; i++) {
    const next = new Map<number, number>();
    for (const j of b2j.get(a[i] as string) ?? []) {
      if (j < blo) continue;
      if (j >= bhi) break;
      const k = (j2len.get(j - 1) ?? 0) + 1;
      next.set(j, k);
      if (k > bestsize) {
        besti = i - k + 1;
        bestj = j - k + 1;
        bestsize = k;
      }
    }
    j2len = next;
  }
  return [besti, bestj, bestsize] as const;
}

/** `SequenceMatcher(None, a, b).ratio()`. */
export function ratio(a: string, b: string): number {
  const total = a.length + b.length;
  if (!total) return 1;
  let matches = 0;
  const queue: [number, number, number, number][] = [[0, a.length, 0, b.length]];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop() as [number, number, number, number];
    const [i, j, k] = longestMatch(a, b, alo, ahi, blo, bhi);
    if (!k) continue;
    matches += k;
    if (alo < i && blo < j) queue.push([alo, i, blo, j]);
    if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
  }
  return (2 * matches) / total;
}

/** `get_close_matches(word, possibilities, n, cutoff)` : meilleurs scores d'abord, à égalité la chaîne la plus grande. */
export function getCloseMatches(
  word: string,
  possibilities: readonly string[],
  n = 3,
  cutoff = 0.6,
): string[] {
  return possibilities
    .map((x) => [ratio(x, word), x] as const)
    .filter(([s]) => s >= cutoff)
    .sort(([s1, x1], [s2, x2]) => s2 - s1 || (x1 < x2 ? 1 : x1 > x2 ? -1 : 0))
    .slice(0, n)
    .map(([, x]) => x);
}

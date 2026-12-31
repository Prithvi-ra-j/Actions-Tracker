function withinOneEdit(query: string, term: string): boolean {
  if (Math.abs(query.length - term.length) > 1) return false;
  let index = 0;
  while (index < query.length && query[index] === term[index]) index++;
  if (query.length === term.length) {
    return query.slice(index + 1) === term.slice(index + 1)
      || (query[index] === term[index + 1] && query[index + 1] === term[index]
        && query.slice(index + 2) === term.slice(index + 2));
  }
  const [longer, shorter] = query.length > term.length ? [query, term] : [term, query];
  return longer.slice(index + 1) === shorter.slice(index);
}

export function aliasMatchRank(query: string, name: string, aliases: readonly string[] = []): number {
  const title = name.toLocaleLowerCase();
  const terms = [title, ...aliases];
  if (query !== title && aliases.includes(query)) return 0;
  if (terms.some(term => term.includes(query)) || aliases.some(alias => ` ${query} `.includes(` ${alias} `))) return 1;
  if (query.length >= 4 && terms.some(term =>
    [term, ...term.split(/[^\p{L}\p{N}]+/u)].some(part => part.length >= 3 && withinOneEdit(query, part))
  )) return 2;
  return Infinity;
}

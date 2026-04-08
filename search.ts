import type { KnowledgeEntry } from "./indexer.js";
import { tokenizeText } from "./indexer.js";

interface SearchResult {
  entry: KnowledgeEntry;
  score: number;
}

/**
 * Score a knowledge entry against a search query.
 *
 * Scoring priorities:
 *   1. Exact phrase match in description (highest signal)
 *   2. Exact phrase match in name
 *   3. Individual keyword overlap with extracted keywords
 *   4. Substring matches in description, name, and file path
 */
function scoreEntry(
  entry: KnowledgeEntry,
  queryTokens: string[],
  queryRaw: string,
): number {
  let score = 0;
  const descLower = entry.description.toLowerCase();
  const nameLower = entry.name.toLowerCase();

  if (descLower.includes(queryRaw)) {
    score += 10;
  }

  if (nameLower.includes(queryRaw)) {
    score += 8;
  }

  for (const token of queryTokens) {
    if (entry.keywords.includes(token)) {
      score += 3;
    }

    if (descLower.includes(token)) {
      score += 2;
    }

    if (nameLower.includes(token)) {
      score += 2;
    }

    if (entry.filePath.toLowerCase().includes(token)) {
      score += 1;
    }
  }

  return score;
}

/**
 * Search the knowledge index for entries matching a query.
 * Returns the top N results with score > 0, sorted by relevance.
 */
export function searchKnowledge(
  index: KnowledgeEntry[],
  query: string,
  maxResults: number = 3,
): KnowledgeEntry[] {
  const queryRaw = query.toLowerCase().trim();
  const queryTokens = tokenizeText(queryRaw);

  if (queryTokens.length === 0) {
    return [];
  }

  const scored: SearchResult[] = index
    .map((entry) => ({
      entry,
      score: scoreEntry(entry, queryTokens, queryRaw),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, maxResults).map((r) => r.entry);
}

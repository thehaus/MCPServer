import { readdir, readFile } from "node:fs/promises";
import { join, relative, basename } from "node:path";
import matter from "gray-matter";

export interface KnowledgeEntry {
  /** Relative path from the skills-repo root (forward-slash normalized) */
  filePath: string;
  /** From frontmatter: name */
  name: string;
  /** From frontmatter: description */
  description: string;
  /** Markdown body with frontmatter stripped */
  body: string;
  /** Lowercased keywords extracted from name, description, headings, and filename */
  keywords: string[];
}

/** Common English stopwords to exclude from keyword extraction */
export const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "any", "can",
  "had", "her", "was", "one", "our", "out", "has", "his", "how", "its",
  "may", "new", "now", "old", "see", "way", "who", "did", "get", "let",
  "say", "she", "too", "use", "this", "that", "with", "have", "from",
  "they", "been", "said", "each", "which", "their", "will", "other",
  "about", "many", "then", "them", "these", "some", "would", "make",
  "like", "into", "could", "time", "very", "when", "come", "made",
  "after", "also", "used", "should", "being", "does", "what", "where",
  "there", "those", "while", "such", "just", "than", "more",
]);

/**
 * Tokenize free text into searchable lowercase keywords.
 * Removes punctuation, stopwords, and very short tokens.
 */
export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

/**
 * Extract searchable keywords from a knowledge entry.
 * Sources: filename, frontmatter name, frontmatter description, markdown headings.
 */
function extractKeywords(
  filePath: string,
  name: string,
  description: string,
  body: string,
): string[] {
  const sources: string[] = [];

  const fileBaseName = basename(filePath, ".md").replace(/[-_]/g, " ");
  sources.push(fileBaseName);

  sources.push(name.replace(/[-_]/g, " "));
  sources.push(description);

  const headings = body.match(/^#{1,4}\s+(.+)$/gm);
  if (headings) {
    for (const heading of headings) {
      sources.push(heading.replace(/^#+\s+/, ""));
    }
  }

  return [...new Set(tokenizeText(sources.join(" ")))];
}

/**
 * Recursively find all .md files under a directory.
 */
async function findMarkdownFiles(dir: string): Promise<string[]> {
  const results: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await findMarkdownFiles(fullPath)));
    } else if (entry.name.endsWith(".md")) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Normalize a file path to always use forward slashes.
 * Ensures consistent paths regardless of OS.
 */
function normalizePath(filePath: string): string {
  return filePath.split(/[\\/]/).join("/");
}

/**
 * Scan the skills-repo and build the knowledge index.
 * Looks in domain-knowledge/ and skills/ subdirectories.
 */
export async function buildIndex(repoRoot: string): Promise<KnowledgeEntry[]> {
  const scanDirs = [join(repoRoot, "domain-knowledge"), join(repoRoot, "skills")];

  const entries: KnowledgeEntry[] = [];

  for (const dir of scanDirs) {
    let mdFiles: string[];
    try {
      mdFiles = await findMarkdownFiles(dir);
    } catch {
      console.error(`[indexer] Skipping missing directory: ${dir}`);
      continue;
    }

    for (const filePath of mdFiles) {
      const raw = await readFile(filePath, "utf-8");
      const { data: frontmatter, content: body } = matter(raw);

      const name =
        (typeof frontmatter.name === "string" && frontmatter.name) ||
        basename(filePath, ".md");
      const description =
        (typeof frontmatter.description === "string" && frontmatter.description) ||
        "";

      if (!description) {
        console.error(
          `[indexer] Warning: ${filePath} has no description in frontmatter — it will be harder to match.`,
        );
      }

      const relPath = normalizePath(relative(repoRoot, filePath));
      const keywords = extractKeywords(relPath, name, description, body);

      entries.push({
        filePath: relPath,
        name,
        description,
        body,
        keywords,
      });
    }
  }

  console.error(`[indexer] Indexed ${entries.length} knowledge files from ${repoRoot}`);
  return entries;
}

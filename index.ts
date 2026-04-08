#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { resolve } from "node:path";
import { buildIndex, type KnowledgeEntry } from "./indexer.js";
import { searchKnowledge } from "./search.js";

/**
 * Build the tool description dynamically from the indexed knowledge entries.
 * The agent reads this description to decide whether to call the tool,
 * so we list every topic the knowledge base covers.
 *
 * Caps the listed entries to avoid blowing up token usage on large corpora.
 */
function buildToolDescription(entries: KnowledgeEntry[]): string {
  const MAX_LISTED = 15;

  const header =
    "Search the internal domain knowledge base for architecture decisions, " +
    "coding standards, and engineering patterns used by our team. " +
    "Use this tool when the user's question might relate to any of the following topics:\n\n";

  const listed = entries.slice(0, MAX_LISTED);
  const topics = listed.map((e) => `- ${e.name}: ${e.description}`).join("\n");

  const overflow =
    entries.length > MAX_LISTED
      ? `\n\n...and ${entries.length - MAX_LISTED} more documents. Use list_knowledge to see all.`
      : "";

  const footer =
    "\n\nPass a natural language query describing what you need. " +
    "Returns the markdown content of matching knowledge documents.";

  return header + topics + overflow + footer;
}

async function main() {
  // Resolve the skills-repo path.
  // Default: ./skills-repo relative to CWD. Override with SKILLS_REPO_PATH env var.
  const repoRoot = resolve(process.env["SKILLS_REPO_PATH"] || "./skills-repo");

  console.error(`[server] Indexing knowledge from: ${repoRoot}`);
  const index = await buildIndex(repoRoot);

  if (index.length === 0) {
    console.error(
      "[server] WARNING: No knowledge files found. The tool will be registered but won't return results.",
    );
  }

  const toolDescription = buildToolDescription(index);
  console.error(`[server] Tool description:\n${toolDescription}\n`);

  const server = new McpServer({
    name: "knowledge-server",
    version: "1.0.0",
  });

  server.registerTool(
    "search_knowledge",
    {
      title: "Search Knowledge Base",
      description: toolDescription,
      inputSchema: {
        query: z
          .string()
          .describe(
            "Natural language search query, e.g. 'uuid generation' or 'how do we handle logging'",
          ),
        max_results: z
          .number()
          .int()
          .min(1)
          .max(10)
          .default(3)
          .describe("Maximum number of documents to return (1-10, default: 3)"),
      },
    },
    async ({ query, max_results }) => {
      const results = searchKnowledge(index, query, max_results);

      if (results.length === 0) {
        return {
          content: [
            {
              type: "text" as const,
              text: `No matching knowledge documents found for query: "${query}". Try broader terms or check the available topics in the tool description.`,
            },
          ],
        };
      }

      const responseText = results
        .map((entry) => {
          return [
            `## ${entry.name}`,
            `**Source:** ${entry.filePath}`,
            `**Description:** ${entry.description}`,
            "",
            entry.body.trim(),
          ].join("\n");
        })
        .join("\n\n---\n\n");

      return {
        content: [
          {
            type: "text" as const,
            text: responseText,
          },
        ],
      };
    },
  );

  server.registerTool(
    "list_knowledge",
    {
      title: "List Knowledge Documents",
      description:
        "List all available domain knowledge documents with their names, " +
        "descriptions, and file paths. Use this to browse what knowledge is " +
        "available before searching for specifics.",
      inputSchema: {},
    },
    async () => {
      const listing = index
        .map((e) => `- **${e.name}** (${e.filePath}): ${e.description}`)
        .join("\n");

      return {
        content: [
          {
            type: "text" as const,
            text: listing || "No knowledge documents are currently indexed.",
          },
        ],
      };
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error("[server] Knowledge MCP server running on stdio");
}

main().catch((err) => {
  console.error("[server] Fatal error:", err);
  process.exit(1);
});

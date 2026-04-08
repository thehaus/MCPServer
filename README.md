# Knowledge MCP Server for Codex

An MCP server that exposes your team's domain-knowledge markdown files to Codex. It scans a repository of `.md` files with YAML frontmatter, builds a keyword index, and exposes search tools Codex can call during a task.

## What it does

On startup the server:

1. Scans `domain-knowledge/` and `skills/` recursively
2. Parses frontmatter with `gray-matter`
3. Extracts keywords from filenames, names, descriptions, and headings
4. Registers MCP tools for listing and searching the corpus
5. Returns cleaned markdown bodies without frontmatter

## Markdown file format

Each document should include frontmatter like this:

```markdown
---
name: my-skill-name
description: Use this when working on X, Y, or Z.
---

# Actual Content Here
...
```

## Setup

```bash
npm install
npm run build
```

## Configure for Codex

Codex supports MCP server configuration through the CLI or `~/.codex/config.toml`.

### Option 1: add the server with the Codex CLI

```bash
codex mcp add knowledge \
  --env SKILLS_REPO_PATH=/absolute/path/to/skills-repo \
  -- node /absolute/path/to/knowledge-mcp-server/build/index.js
```

### Option 2: add it in `~/.codex/config.toml`

```toml
[mcp_servers.knowledge]
command = "node"
args = ["/absolute/path/to/knowledge-mcp-server/build/index.js"]

[mcp_servers.knowledge.env]
SKILLS_REPO_PATH = "/absolute/path/to/skills-repo"
```

## Add Codex instructions with `AGENTS.md`

Create an `AGENTS.md` file in your repo with guidance like:

```md
Use the `knowledge` MCP server when a task may depend on our internal architecture, domain rules, engineering conventions, or prior decisions.

Search before making assumptions about internal patterns.

Prefer `list_knowledge` when you need to discover what exists, and `search_knowledge` when you already have a topic or question.
```

## Tools exposed

### `search_knowledge`

* `query` (string, required): natural-language search query
* `max_results` (integer, optional, default 3, range 1-10): number of documents to return

### `list_knowledge`

* no parameters
* lists all indexed documents with names, descriptions, and file paths

## Adding new knowledge

1. Create a `.md` file in `domain-knowledge/` or `skills/`
2. Add `name` and `description` in frontmatter
3. Restart the MCP server so it rebuilds the index

## Notes

This server is intentionally tool-first rather than resource-first. That matches the common Codex workflow where the agent decides mid-task that it needs internal knowledge and fetches it immediately through a tool call, instead of depending on the host or user to attach resources in advance.

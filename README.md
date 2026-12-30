# Noteboxd Perfume MCP

A [Model Context Protocol](https://modelcontextprotocol.io) server (and API) for **perfume and
fragrance** data. Connect Claude, ChatGPT, Cursor, or any MCP client to the
[Noteboxd](https://www.noteboxd.com) fragrance encyclopedia: fragrances, notes, accords, brands,
perfumers, community reviews, and charts.

[![npm version](https://img.shields.io/npm/v/@noteboxd/mcp?color=2b54d4)](https://www.npmjs.com/package/@noteboxd/mcp)
[![license](https://img.shields.io/npm/l/@noteboxd/mcp?color=2b54d4)](./LICENSE)

Once connected, you can ask things like:

- "I own Oud Wood and Aventus. What else should I try for cold-weather formal wear?"
- "Compare Bleu de Chanel and Dior Sauvage."
- "What are reviewers saying about Baccarat Rouge 540?"

The assistant answers from Noteboxd's data instead of guessing.

## Choose hosted or local

**Recommended for most people:** connect directly to the [hosted Noteboxd Perfume MCP](https://mcp.noteboxd.com/) at `https://mcp.noteboxd.com/mcp` using OAuth. No local installer or developer API key is required for personal MCP sign-in. See [hosted MCP clients and plan limits](https://docs.noteboxd.com/mcp/clients).

This repository is the **local read-only stdio server** for developers who want to use a developer API key. Version `0.2.1` and later use the commercial **API v2**. Upgrade before the December 31, 2026 API v1 retirement; older versions use API v1. Hosted MCP and local REST-backed MCP have different tools and allowances.

## Quickstart (local)

1. Verify your developer account at [developers.noteboxd.com](https://developers.noteboxd.com), accept the [v2 API terms](https://www.noteboxd.com/legal/api-terms) and create a key. Free evaluation supports selected endpoints; see pricing below.
2. Add the server to your MCP client (see below).
3. Ask your assistant about fragrance.

```bash
NOTEBOXD_API_KEY=nb_live_your_key npx -y @noteboxd/mcp@latest
```

## Install

Every client uses the same command (`npx -y @noteboxd/mcp@latest`) with your key in `NOTEBOXD_API_KEY`.

### Claude Desktop / Claude Code

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "noteboxd": {
      "command": "npx",
      "args": ["-y", "@noteboxd/mcp@latest"],
      "env": { "NOTEBOXD_API_KEY": "nb_live_your_key" }
    }
  }
}
```

### Cursor

[![Add to Cursor](https://img.shields.io/badge/Add%20to-Cursor-000000)](cursor://anysphere.cursor-deeplink/mcp/install?name=noteboxd&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIkBub3RlYm94ZC9tY3BAbGF0ZXN0Il0sImVudiI6eyJOT1RFQk9YRF9BUElfS0VZIjoibmJfbGl2ZV95b3VyX2tleSJ9fQ==)

Then set your real key. Or add the JSON block above to `~/.cursor/mcp.json`.

### VS Code

```json
{
  "servers": {
    "noteboxd": {
      "command": "npx",
      "args": ["-y", "@noteboxd/mcp@latest"],
      "env": { "NOTEBOXD_API_KEY": "nb_live_your_key" }
    }
  }
}
```

### Hosted alternative

Noteboxd also runs the hosted Perfume MCP server at `https://mcp.noteboxd.com/mcp` (Streamable HTTP, with
OAuth sign-in) if you would rather not run anything locally. This package is the local,
open-source option.

## Tools

All tools are read-only, return the actual API v2 JSON unchanged (including errors, pagination and signed image URLs), and perform a single request per invocation. The SDK does not automatically fetch more records, retry requests or cache data. API requests may consume your developer allowance or prepaid balance; read-only does not mean free. Paid-only tools below require eligible paid usage or granted credits. Use the hosted alternative for personal account tools.

### Search and discovery
| Tool | Description |
| --- | --- |
| `search` | Keyword hits across fragrances, brands, notes, perfumers |
| `search_fragrances` | Filter fragrances by brand, note(s), family, accord(s); cursor and response views |
| `trending` | Trending fragrances and notes (paid-only) |
| `list_charts`, `get_chart` | Chart index (free evaluation), individual leaderboard (paid-only) |

### Fragrances
| Tool | Description |
| --- | --- |
| `get_fragrance` | Profile with response views; default detailed |
| `get_fragrance_reviews` | Up to 5 top helpful community reviews (paid-only) |
| `get_similar_fragrances` | Similar fragrances, with explanations (paid-only) |
| `get_wearing_stats` | Wearing counts and performance votes, with privacy suppression (paid-only) |
| `compare_fragrances` | Two fragrances compared, with optional AI prose (paid-only) |
| `get_review_digest` | Short AI summary of a fragrance's reviews, if available (paid-only) |
| `batch_get_fragrances` | Up to 100 fragrances by id or slug in one call (paid-only) |
| `enrich_fragrance` | Profile, votes, similar and up to 5 top reviews (paid-only) |

### Brands, perfumers, notes
| Tool | Description |
| --- | --- |
| `get_brand`, `list_brand_fragrances` | Brand profile and catalogue |
| `get_perfumer` | Perfumer profile and top creations |
| `list_notes`, `get_note` | Browse notes and single-note profiles |
| `list_accords`, `get_accord` | Cursor-paginated accords and accord details |

### Upgrading from 0.1.x

Restart your MCP client and refresh its tool definitions after installing the new package. The 19 existing tool names remain, and `get_accord` is new. The API v2 response shape and inputs differ:

- `search`: use `type=fragrances`, `brands`, `notes`, `perfumers` or `all`; legacy singular entity types are translated. Collection search is unavailable. Search hits use `id` (entity slug for non-fragrance results) rather than a guaranteed `slug` field.
- `search_fragrances`: provide at least one structured filter. API v2 has no combined keyword or price filter; use `search` for keyword lookup. Legacy `q`/`price_range` arguments are rejected rather than silently ignored. Notes and accords support up to five comma-separated slugs and `note_mode`/`accord_mode` (`all` or `any`).
- `get_fragrance_reviews`: no paginated archive; returns up to 5 top reviews. `page=1` is tolerated; later pages are rejected. Display each author's username and the provided Noteboxd attribution.
- `get_similar_fragrances`: request 1–20; the engine may return at most 12. Similarity is a score (not a verified match percentage).
- `list_brand_fragrances`, `search_fragrances`, `list_notes`, `list_accords`: use the returned `pagination.nextCursor` unchanged. Brand page numbers beyond 1 and custom note sorting are unavailable; the tool rejects those legacy options before making an API request. Notes and accords use slug order.
- `trending`: separate `fragrances` and `notes` counts (1–20); the old `limit` sets both if no explicit count is given.
- `enrich_fragrance`: `review_limit` is 0–5; `0` avoids review charges. `batch_get_fragrances`: match results by id/slug, not position, and inspect `notFound`.
- `get_fragrance` defaults to `detailed`; list and batch default to `basic`. Select `identity`, `tile` or `header` when suitable. Brand, perfumer and note details retain the nested `data.data` envelope in default `full` view and differ in projected views. See [the v2 API reference](https://docs.noteboxd.com/api-reference/overview).

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `NOTEBOXD_API_KEY` | yes | Your `nb_live_` key from [developers.noteboxd.com](https://developers.noteboxd.com) |
| `NOTEBOXD_API_BASE_URL` | no | Override the API origin (default `https://api.noteboxd.com`) |

You can also pass the key with `--api-key nb_live_...`.

## How it works

This is a thin local server. It speaks MCP to your client over stdio and forwards each tool call
to `api.noteboxd.com/v2` using your key. It stores no data and holds no credentials beyond the key
you provide.

```
AI client  --stdio-->  noteboxd-mcp  --HTTPS + your key-->  api.noteboxd.com/v2
```

## Examples

See [`examples/`](./examples) for runnable code: curl, TypeScript, and Python.

## Pricing

The package is free and open source. API usage is not automatically free: Free evaluation has a 2 requests/second and 50 requests/day limit for API v2, a combined 500 calls/month Free cap across API and MCP, distinct-record quotas, and selected endpoints only. Paid-only operations include similarity, top reviews, wearing stats, comparisons, AI review digests, batch lookups, enrichment, trending and individual chart leaderboards. Search, fragrance views and taxonomy have per-result or per-record pricing. Check [live OpenAPI pricing](https://api.noteboxd.com/v2/openapi.json), [developer pricing](https://developers.noteboxd.com/#pricing) and [limits](https://docs.noteboxd.com/concepts/rate-limits); do not assume all tools cost one flat fee.

Images are display-only signed URLs: preserve the full URL, including `exp` and `sig`, do not strip expiration/signature or rehost images, and refresh using the API within your plan's cache window. The local server has no persistent cache or conditional revalidation; each invocation makes a new request. See [licensing and images](https://docs.noteboxd.com/concepts/licensing-and-images) and [API terms](https://www.noteboxd.com/legal/api-terms). Never put your API key in browser code or share it with an untrusted API origin.

## License

[MIT](./LICENSE)

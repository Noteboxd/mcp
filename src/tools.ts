import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NoteboxdClient, NoteboxdApiError } from "./client.js";

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

function ok(data: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

function fail(err: unknown): ToolResult {
  if (err instanceof NoteboxdApiError) {
    return {
      content: [{ type: "text", text: `Noteboxd API error ${err.status} (${err.code}): ${err.message}` }],
      isError: true,
    };
  }
  return {
    content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
    isError: true,
  };
}

const PRICE_RANGES = ["BUDGET", "MIDRANGE", "PREMIUM"] as const;

export function registerTools(server: McpServer, client: NoteboxdClient): void {
  server.registerTool(
    "search",
    {
      description:
        "Search across fragrances, brands, notes, perfumers, and collections in one call. Good for quick lookups. Use search_fragrances for filtered fragrance queries.",
      inputSchema: {
        q: z.string().min(2).max(200).describe("Search query (min 2 chars)"),
        type: z
          .enum(["fragrance", "note", "brand", "perfumer", "collection"])
          .optional()
          .describe("Restrict results to one entity type"),
        limit: z.number().int().min(1).max(25).optional().describe("Max results (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ q, type, limit }) => {
      try {
        return ok(await client.request("/v1/search", { query: { q, type, limit } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "trending",
    {
      description: "Trending search queries and the most-worn fragrances right now.",
      inputSchema: {
        limit: z.number().int().min(1).max(50).optional().describe("Max items (default 10)"),
      },
      annotations: READ_ONLY,
    },
    async ({ limit }) => {
      try {
        return ok(await client.request("/v1/trending", { query: { limit } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_charts",
    {
      description: "List available chart rankings. Use get_chart with a slug for the full leaderboard.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        return ok(await client.request("/v1/charts"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_chart",
    {
      description: "Get a chart leaderboard by slug, for example 'top-rated' or 'top-rated-brand-chanel'.",
      inputSchema: {
        slug: z.string().min(1).describe("Chart slug"),
      },
      annotations: READ_ONLY,
    },
    async ({ slug }) => {
      try {
        return ok(await client.request(`/v1/charts/${encodeURIComponent(slug)}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "search_fragrances",
    {
      description:
        "Filter fragrances with cursor pagination. Requires at least one filter (q, brand, note, family, or price_range). Use search for open keyword lookups.",
      inputSchema: {
        q: z.string().trim().min(1).max(100).optional().describe("Free text over fragrance and brand names"),
        brand: z.string().optional().describe("Brand slug, for example 'creed'"),
        note: z.string().optional().describe("Note slug, for example 'oud'"),
        family: z.string().optional().describe("Olfactory family, for example 'woody'"),
        price_range: z.enum(PRICE_RANGES).optional().describe("BUDGET, MIDRANGE, or PREMIUM"),
        cursor: z.string().optional().describe("Cursor from a previous page's nextCursor"),
        limit: z.number().int().min(1).max(50).optional().describe("Page size (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ q, brand, note, family, price_range, cursor, limit }) => {
      try {
        return ok(
          await client.request("/v1/fragrances", {
            query: { q, brand, note, family, priceRange: price_range, cursor, limit },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_fragrance",
    {
      description:
        "Get the full profile for one fragrance by id or slug (for example 'tom-ford/oud-wood'): notes, accords, perfumer, and community score.",
      inputSchema: {
        id: z.string().min(1).describe("Fragrance id or slug"),
      },
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      try {
        return ok(await client.request(`/v1/fragrances/${encodeURIComponent(id)}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_fragrance_reviews",
    {
      description: "Get paginated community reviews for a fragrance (id or slug).",
      inputSchema: {
        id: z.string().min(1).describe("Fragrance id or slug"),
        page: z.number().int().min(1).optional().describe("Page number (default 1)"),
        limit: z.number().int().min(1).max(50).optional().describe("Page size (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ id, page, limit }) => {
      try {
        return ok(
          await client.request(`/v1/fragrances/${encodeURIComponent(id)}/reviews`, {
            query: { page, limit },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_similar_fragrances",
    {
      description: "Find fragrances with a similar accord profile to a given fragrance (id or slug).",
      inputSchema: {
        id: z.string().min(1).describe("Fragrance id or slug"),
        limit: z.number().int().min(1).max(50).optional().describe("Max results (default 12)"),
      },
      annotations: READ_ONLY,
    },
    async ({ id, limit }) => {
      try {
        return ok(
          await client.request(`/v1/fragrances/${encodeURIComponent(id)}/similar`, {
            query: { limit },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_wearing_stats",
    {
      description: "Aggregate wearing counts for a fragrance (id or slug) over the last day, 7 days, and 30 days.",
      inputSchema: {
        id: z.string().min(1).describe("Fragrance id or slug"),
      },
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      try {
        return ok(await client.request(`/v1/fragrances/${encodeURIComponent(id)}/wearing-stats`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "compare_fragrances",
    {
      description:
        "Compare two fragrances: shared and distinct notes, accords, families, and scores, plus a written synthesis of their character. Takes fragrance ids.",
      inputSchema: {
        a: z.string().min(1).describe("First fragrance id"),
        b: z.string().min(1).describe("Second fragrance id (must differ from a)"),
      },
      annotations: READ_ONLY,
    },
    async ({ a, b }) => {
      try {
        return ok(await client.request("/v1/fragrances/compare", { query: { a, b } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_review_digest",
    {
      description: "Get a short summary of a fragrance's community reviews (id or slug).",
      inputSchema: {
        id: z.string().min(1).describe("Fragrance id or slug"),
      },
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      try {
        return ok(await client.request(`/v1/fragrances/${encodeURIComponent(id)}/review-digest`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "batch_get_fragrances",
    {
      description: "Fetch up to 50 fragrances by id in a single call.",
      inputSchema: {
        ids: z.array(z.string().min(1)).min(1).max(50).describe("1 to 50 fragrance ids"),
      },
      annotations: READ_ONLY,
    },
    async ({ ids }) => {
      try {
        return ok(await client.request("/v1/fragrances/batch", { body: { ids } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "enrich_fragrance",
    {
      description: "Fetch a fragrance with its notes, accords, recent reviews, and similar fragrances in one call.",
      inputSchema: {
        id: z.string().min(1).describe("Fragrance id or slug"),
        similar_limit: z.number().int().min(1).max(20).optional().describe("Number of similar fragrances"),
        review_limit: z.number().int().min(1).max(20).optional().describe("Number of reviews"),
      },
      annotations: READ_ONLY,
    },
    async ({ id, similar_limit, review_limit }) => {
      try {
        return ok(
          await client.request("/v1/fragrances/enrich", {
            body: { id, similarLimit: similar_limit, reviewLimit: review_limit },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_brand",
    {
      description: "Get a brand profile and its top fragrances by slug.",
      inputSchema: {
        slug: z.string().min(1).describe("Brand slug, for example 'maison-francis-kurkdjian'"),
      },
      annotations: READ_ONLY,
    },
    async ({ slug }) => {
      try {
        return ok(await client.request(`/v1/brands/${encodeURIComponent(slug)}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_brand_fragrances",
    {
      description: "Get a brand's full catalogue by slug, ordered by community score, with pagination.",
      inputSchema: {
        slug: z.string().min(1).describe("Brand slug"),
        page: z.number().int().min(1).optional().describe("Page number (default 1)"),
        limit: z.number().int().min(1).max(50).optional().describe("Page size (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, page, limit }) => {
      try {
        return ok(
          await client.request(`/v1/brands/${encodeURIComponent(slug)}/fragrances`, {
            query: { page, limit },
          }),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_perfumer",
    {
      description: "Get a perfumer profile and their top creations by slug.",
      inputSchema: {
        slug: z.string().min(1).describe("Perfumer slug, for example 'francis-kurkdjian'"),
      },
      annotations: READ_ONLY,
    },
    async ({ slug }) => {
      try {
        return ok(await client.request(`/v1/perfumers/${encodeURIComponent(slug)}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_notes",
    {
      description: "Browse fragrance notes, optionally filtered by family and sorted by popularity or name.",
      inputSchema: {
        family: z.string().optional().describe("Filter by family, for example 'woody' or 'floral'"),
        sort: z.enum(["popular", "name"]).optional().describe("Sort order (default popular)"),
        limit: z.number().int().min(1).max(50).optional().describe("Max results (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ family, sort, limit }) => {
      try {
        return ok(await client.request("/v1/notes", { query: { family, sort, limit } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_note",
    {
      description: "Get a note profile and its top fragrances by slug.",
      inputSchema: {
        slug: z.string().min(1).describe("Note slug, for example 'oud', 'bergamot', or 'iris'"),
      },
      annotations: READ_ONLY,
    },
    async ({ slug }) => {
      try {
        return ok(await client.request(`/v1/notes/${encodeURIComponent(slug)}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_accords",
    {
      description: "List all accord families.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        return ok(await client.request("/v1/accords"));
      } catch (e) {
        return fail(e);
      }
    },
  );
}

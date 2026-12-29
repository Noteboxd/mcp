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

const identifier = () => z.string().trim().min(1).max(160);
const cursor = () => z.string().trim().min(1).max(512).optional().describe("Opaque pagination.nextCursor from the previous result");
const fragranceView = () => z.enum(["basic", "identity", "tile", "detailed", "header"]).optional().describe("Response view: basic/identity/tile $0.005 per record; detailed/header $0.010 per record (paid usage)");
const entityView = () => z.enum(["full", "identity", "tile", "header"]).optional().describe("Full view includes top fragrances; projected views omit them");
const topLimit = () => z.number().int().min(1).max(20).optional().describe("Maximum top fragrances in full view (default 10)");
const slugList = () => z.string().trim().min(1).max(850).refine(value => {
  const parts = value.split(",").map(s => s.trim());
  return parts.every(s => s.length > 0 && s.length <= 160) && new Set(parts).size <= 5;
}, "Supply up to five nonempty comma-separated slugs").optional();
const unsupported = (message: string) => fail(new Error(message));
const SEARCH_TYPES = {
  all: "all", fragrance: "fragrances", fragrances: "fragrances", brand: "brands", brands: "brands",
  note: "notes", notes: "notes", perfumer: "perfumers", perfumers: "perfumers",
} as const;

export function registerTools(server: McpServer, client: NoteboxdClient): void {
  server.registerTool(
    "search",
    {
      description:
        "Keyword search across fragrances, brands, notes and perfumers. Returns ranked hits (not full profiles). Use search_fragrances for structured filters. Collection search is not available via API v2. All plans; paid usage $0.005 + $0.001 per hit.",
      inputSchema: {
        q: z.string().trim().min(2).max(120).describe("Search query (min 2 chars)"),
        type: z
          .enum(["all", "fragrance", "fragrances", "note", "notes", "brand", "brands", "perfumer", "perfumers"])
          .optional()
          .describe("Restrict results to one entity type"),
        limit: z.number().int().min(1).max(25).optional().describe("Max results (default 10)"),
      },
      annotations: READ_ONLY,
    },
    async ({ q, type, limit }) => {
      try {
        return ok(await client.request("/v2/search", { query: { q, type: type ? SEARCH_TYPES[type] : undefined, limit } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "trending",
    {
      description: "Trending fragrance and note snapshot. Paid plans or granted credits only; $0.030 per call.",
      inputSchema: {
        fragrances: z.number().int().min(1).max(20).optional().describe("Fragrance count (default 10)"),
        notes: z.number().int().min(1).max(20).optional().describe("Note count (default 8)"),
        limit: z.number().int().min(1).max(20).optional().describe("Deprecated: set both counts when neither is specified"),
      },
      annotations: READ_ONLY,
    },
    async ({ fragrances, notes, limit }) => {
      if (limit !== undefined && (fragrances !== undefined || notes !== undefined)) return unsupported("Use either legacy limit or fragrances/notes, not both.");
      try {
        return ok(await client.request("/v2/trending", { query: { fragrances: fragrances ?? limit, notes: notes ?? limit } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_charts",
    {
      description: "List published charts. Use get_chart with a returned slug for the leaderboard. All plans; paid usage $0.005 per call.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => {
      try {
        return ok(await client.request("/v2/charts"));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_chart",
    {
      description: "Get a published chart leaderboard by slug from list_charts (e.g. top-rated-all-time). Paid plans or granted credits only; $0.020 + $0.001 per entry, up to 100.",
      inputSchema: {
        slug: identifier().describe("Chart slug"),
      },
      annotations: READ_ONLY,
    },
    async ({ slug }) => {
      try {
        return ok(await client.request(`/v2/charts/${encodeURIComponent(slug)}`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "search_fragrances",
    {
      description:
        "Cursor-paginated fragrance records. Requires brand, family, note, or accord; use search for keyword lookups. API v2 does not support combined keyword/price filters. All plans; paid usage billed per record according to view.",
      inputSchema: {
        brand: identifier().optional().describe("Brand slug, for example 'creed'"),
        note: slugList().describe("Up to five comma-separated note slugs"),
        note_mode: z.enum(["all", "any"]).optional().describe("Match all or any requested notes (default all)"),
        accord: slugList().describe("Up to five comma-separated accord slugs"),
        accord_mode: z.enum(["all", "any"]).optional().describe("Match all or any requested accords (default all)"),
        family: z.string().trim().min(1).max(80).optional().describe("Olfactory family, for example 'woody'"),
        view: fragranceView(),
        cursor: cursor(),
        q: z.string().optional().describe("Unsupported legacy argument: use search instead"),
        price_range: z.string().optional().describe("Unsupported legacy argument: API v2 has no price filter"),
        limit: z.number().int().min(1).max(50).optional().describe("Page size (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ q, brand, note, family, price_range, cursor, limit, note_mode, accord, accord_mode, view }) => {
      if (q !== undefined || price_range !== undefined) return unsupported("API v2 does not support keyword or price filters here. Use search for keywords; do not assume price filtering.");
      if (!brand && !note && !family && !accord) return unsupported("Provide at least one of brand, note, family or accord.");
      try {
        return ok(
          await client.request("/v2/fragrances", {
            query: { brand, note, noteMode: note_mode, family, accord, accordMode: accord_mode, view, cursor, limit },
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
        "Get a fragrance by id or slug (e.g. tom-ford/oud-wood), detailed by default with notes, accords and perfumers. All plans; paid usage billed by view.",
      inputSchema: {
        id: identifier().describe("Fragrance id or slug"),
        view: fragranceView(),
      },
      annotations: READ_ONLY,
    },
    async ({ id, view }) => {
      try {
        return ok(await client.request(`/v2/fragrances/${encodeURIComponent(id)}`, { query: { view } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_fragrance_reviews",
    {
      description: "Get up to five top helpful published reviews (not paginated). Preserve the review attribution. Paid plans or granted credits only; $0.010 + $0.003 per review.",
      inputSchema: {
        id: identifier().describe("Fragrance id or slug"),
        page: z.number().int().min(1).max(1).optional().describe("Deprecated: v2 returns one top-review sample only"),
        limit: z.number().int().min(1).max(5).optional().describe("Maximum reviews (default 5)"),
      },
      annotations: READ_ONLY,
    },
    async ({ id, limit }) => {
      try {
        return ok(
          await client.request(`/v2/fragrances/${encodeURIComponent(id)}/reviews`, {
            query: { limit },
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
      description: "Find similar fragrances using vector similarity and note overlap. Paid plans or granted credits only; $0.030 per call.",
      inputSchema: {
        id: identifier().describe("Fragrance id or slug"),
        limit: z.number().int().min(1).max(20).optional().describe("Requested results (default 10; engine may cap at 12)"),
      },
      annotations: READ_ONLY,
    },
    async ({ id, limit }) => {
      try {
        return ok(
          await client.request(`/v2/fragrances/${encodeURIComponent(id)}/similar`, {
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
      description: "Aggregate wearing counts and eight performance dimensions, with low-count privacy suppression. Paid plans or granted credits only; $0.025 per call.",
      inputSchema: {
        id: identifier().describe("Fragrance id or slug"),
      },
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      try {
        return ok(await client.request(`/v2/fragrances/${encodeURIComponent(id)}/wearing-stats`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "compare_fragrances",
    {
      description:
        "Compare two different fragrances: deterministic notes, accords and scores plus optional AI prose (may be null). Paid plans or granted credits only; $0.060 per call, subject to AI allowance.",
      inputSchema: {
        a: identifier().describe("First fragrance id or slug"),
        b: identifier().describe("Second fragrance id or slug (must differ from a)"),
      },
      annotations: READ_ONLY,
    },
    async ({ a, b }) => {
      if (a === b) return unsupported("Compare two different fragrances.");
      try {
        return ok(await client.request("/v2/fragrances/compare", { query: { a, b } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_review_digest",
    {
      description: "Get a short AI digest of community reviews when available. Paid plans or granted credits only; $0.050 per call, subject to AI allowance.",
      inputSchema: {
        id: identifier().describe("Fragrance id or slug"),
      },
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      try {
        return ok(await client.request(`/v2/fragrances/${encodeURIComponent(id)}/review-digest`));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "batch_get_fragrances",
    {
      description: "Fetch up to 100 fragrance ids or slugs in a single call. Unknown ids appear in notFound; results are not positional. Paid plans or granted credits only; billed per matched record by view.",
      inputSchema: {
        ids: z.array(identifier()).min(1).max(100).describe("1 to 100 fragrance ids or unencoded slugs"),
        view: fragranceView(),
      },
      annotations: READ_ONLY,
    },
    async ({ ids, view }) => {
      try {
        return ok(await client.request("/v2/fragrances/batch", { body: { ids, view } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "enrich_fragrance",
    {
      description: "Fetch a fragrance profile, performance votes, similar fragrances, and zero to five top reviews. Preserve review attribution. Paid plans or granted credits only; $0.050 + $0.003 per review.",
      inputSchema: {
        id: identifier().describe("Fragrance id or slug"),
        similar_limit: z.number().int().min(1).max(20).optional().describe("Number of similar fragrances"),
        review_limit: z.number().int().min(0).max(5).optional().describe("Maximum top reviews (default 3; use 0 for none)"),
      },
      annotations: READ_ONLY,
    },
    async ({ id, similar_limit, review_limit }) => {
      try {
        return ok(
          await client.request("/v2/fragrances/enrich", {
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
      description: "Get a brand profile and its top fragrances by slug (full view). All plans; paid usage $0.010 per call.",
      inputSchema: {
        slug: identifier().describe("Brand slug, for example 'maison-francis-kurkdjian'"),
        limit: topLimit(),
        view: entityView(),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, limit, view }) => {
      try {
        return ok(await client.request(`/v2/brands/${encodeURIComponent(slug)}`, { query: { limit, view } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_brand_fragrances",
    {
      description: "Get a brand's catalogue with cursor pagination (pagination.nextCursor). All plans; paid usage per returned record according to view.",
      inputSchema: {
        slug: identifier().describe("Brand slug"),
        page: z.number().int().min(1).max(1).optional().describe("Deprecated: use cursor for subsequent pages"),
        cursor: cursor(),
        view: fragranceView(),
        limit: z.number().int().min(1).max(50).optional().describe("Page size (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, cursor, view, limit }) => {
      try {
        return ok(
          await client.request(`/v2/brands/${encodeURIComponent(slug)}/fragrances`, {
            query: { cursor, view, limit },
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
      description: "Get a perfumer profile and top creations by slug (full view). All plans; paid usage $0.010 per call.",
      inputSchema: {
        slug: identifier().describe("Perfumer slug, for example 'francis-kurkdjian'"),
        limit: topLimit(),
        view: entityView(),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, limit, view }) => {
      try {
        return ok(await client.request(`/v2/perfumers/${encodeURIComponent(slug)}`, { query: { limit, view } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_notes",
    {
      description: "Browse notes ordered by slug, with cursor pagination and optional family filter. All plans; paid usage $0.003 per returned note.",
      inputSchema: {
        family: z.string().trim().min(1).max(80).optional().describe("Filter by family, for example 'woody' or 'floral'"),
        sort: z.string().optional().describe("Unsupported legacy argument: v2 orders by slug"),
        view: z.enum(["basic", "identity", "tile"]).optional(),
        cursor: cursor(),
        limit: z.number().int().min(1).max(50).optional().describe("Max results (default 20)"),
      },
      annotations: READ_ONLY,
    },
    async ({ family, sort, limit, cursor, view }) => {
      if (sort !== undefined) return unsupported("API v2 lists notes in slug order; custom sorting is unavailable.");
      try {
        return ok(await client.request("/v2/notes", { query: { family, view, cursor, limit: limit ?? 20 } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "get_note",
    {
      description: "Get a note profile and its top fragrances by slug (full view). All plans; paid usage $0.010 per call.",
      inputSchema: {
        slug: identifier().describe("Note slug, for example 'oud', 'bergamot', or 'iris'"),
        limit: topLimit(),
        view: entityView(),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, limit, view }) => {
      try {
        return ok(await client.request(`/v2/notes/${encodeURIComponent(slug)}`, { query: { limit, view } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "list_accords",
    {
      description: "List accord families in slug order with cursor pagination. All plans; paid usage $0.002 per returned accord.",
      inputSchema: {
        cursor: cursor(),
        limit: z.number().int().min(1).max(150).optional().describe("Page size (default 50 in this tool)"),
      },
      annotations: READ_ONLY,
    },
    async ({ cursor, limit }) => {
      try {
        return ok(await client.request("/v2/accords", { query: { cursor, limit: limit ?? 50 } }));
      } catch (e) {
        return fail(e);
      }
    },
  );
  server.registerTool(
    "get_accord",
    {
      description: "Get an accord and its top fragrances by slug. All plans; paid usage $0.005 per call.",
      inputSchema: {
        slug: identifier().describe("Accord slug, for example 'woody'"),
        limit: topLimit(),
      },
      annotations: READ_ONLY,
    },
    async ({ slug, limit }) => {
      try {
        return ok(await client.request(`/v2/accords/${encodeURIComponent(slug)}`, { query: { limit } }));
      } catch (e) {
        return fail(e);
      }
    },
  );

}

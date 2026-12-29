/**
 * "What should I try next?" over the public Noteboxd API.
 *
 *   NOTEBOXD_RUN_PAID_EXAMPLES=1 NOTEBOXD_API_KEY=nb_live_... npx tsx examples/typescript/recommend-agent.ts "tom-ford/oud-wood"
 *
 * Requires an eligible paid plan or granted credits for similarity ($0.030/call).
 * Given a fragrance you like (id or slug), it fetches the profile and lists
 * similar fragrances. Plain fetch against api.noteboxd.com/v2, no SDK.
 */

const API_KEY = process.env.NOTEBOXD_API_KEY;
const BASE = process.env.NOTEBOXD_API_BASE_URL ?? "https://api.noteboxd.com";

if (process.env.NOTEBOXD_RUN_PAID_EXAMPLES !== "1") {
  console.error("Set NOTEBOXD_RUN_PAID_EXAMPLES=1 to opt in to the paid similarity example ($0.030 per call plus profile lookup).");
  process.exit(1);
}

if (!API_KEY) {
  console.error("Set NOTEBOXD_API_KEY. Get one free at https://developers.noteboxd.com");
  process.exit(1);
}

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${API_KEY}`, Accept: "application/json" },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`${res.status}: ${(body as any)?.error?.message ?? res.statusText}`);
  }
  return res.json() as Promise<T>;
}

async function main() {
  const seed = process.argv[2] ?? "tom-ford/oud-wood";

  const { data: fragrance } = await api<{ data: { id: string; name: string; brand?: { name: string } } }>(
    `/v2/fragrances/${encodeURIComponent(seed)}`,
  );
  console.log(`You like: ${fragrance.brand?.name ?? ""} ${fragrance.name}`.trim());

  const { data: similar } = await api<{ data: Array<{ name: string; brand?: { name: string }; similarity?: number | null; explanation?: string | null }> }>(
    `/v2/fragrances/${encodeURIComponent(fragrance.id)}/similar?limit=8`,
  );

  console.log("\nYou might also try:");
  for (const s of similar) {
    const match = s.similarity != null ? ` (similarity ${s.similarity.toFixed(3)})` : "";
    console.log(`  • ${s.brand?.name ?? ""} ${s.name}${match}`.trim());
    if (s.explanation) console.log(`    ${s.explanation}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

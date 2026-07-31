/**
 * "What should I try next?" over the public Noteboxd API.
 *
 *   NOTEBOXD_API_KEY=nb_live_... npx tsx examples/typescript/recommend-agent.ts "tom-ford/oud-wood"
 *
 * Given a fragrance you like (id or slug), it fetches the profile and lists
 * similar fragrances. Plain fetch against api.noteboxd.com/v1, no SDK.
 */

const API_KEY = process.env.NOTEBOXD_API_KEY;
const BASE = process.env.NOTEBOXD_API_BASE_URL ?? "https://api.noteboxd.com";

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
    `/v1/fragrances/${encodeURIComponent(seed)}`,
  );
  console.log(`You like: ${fragrance.brand?.name ?? ""} ${fragrance.name}`.trim());

  const { data: similar } = await api<{ data: Array<{ name: string; brand?: { name: string }; matchPercent?: number }> }>(
    `/v1/fragrances/${encodeURIComponent(fragrance.id)}/similar?limit=8`,
  );

  console.log("\nYou might also try:");
  for (const s of similar) {
    const match = s.matchPercent != null ? ` (${s.matchPercent}% match)` : "";
    console.log(`  • ${s.brand?.name ?? ""} ${s.name}${match}`.trim());
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

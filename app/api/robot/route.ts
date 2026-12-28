import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-dynamic";

/** Catatan robot: cabang `data` di GitHub saat tayang, berkas lokal saat di komputer. */
export async function GET() {
  const { DATA_URL, VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: repo } = process.env;
  const url = DATA_URL || (owner && repo ? `https://raw.githubusercontent.com/${owner}/${repo}/data/state.json` : "");
  try {
    let body: string;
    if (url) {
      const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(String(r.status));
      body = await r.text();
    } else body = await readFile(join(process.cwd(), "data", "state.json"), "utf8");
    const { nap: _, ...out } = JSON.parse(body); // daftar koin sepi hanya dipakai robot
    return new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "cache-control": "public, s-maxage=45, stale-while-revalidate=120" } });
  } catch {
    return Response.json({ error: "Catatan robot belum tersedia" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}

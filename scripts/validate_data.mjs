import fs from "node:fs";

const data = JSON.parse(fs.readFileSync("/workspace/thermemap/public/data/baths.json", "utf8"));
const baths = data.baths;
const errors = [];
const ids = new Set();

for (const b of baths) {
  if (!b.id || ids.has(b.id)) errors.push(`Duplicate or missing id: ${b.id}`);
  ids.add(b.id);
  for (const field of ["name", "town", "region", "country", "lat", "lng", "waterTempC", "waterType", "vibe", "worthVisiting", "url", "mapsUrl"]) {
    if (b[field] === null || b[field] === undefined || b[field] === "") {
      errors.push(`${b.id}: missing ${field}`);
    }
  }
  if (typeof b.lat !== "number" || b.lat < 45.2 || b.lat > 49.0) errors.push(`${b.id}: invalid lat ${b.lat}`);
  if (typeof b.lng !== "number" || b.lng < 5.8 || b.lng > 12.0) errors.push(`${b.id}: invalid lng ${b.lng}`);
  if (!["CH", "DE", "AT", "IT"].includes(b.country)) errors.push(`${b.id}: invalid country ${b.country}`);
  if (!["quiet", "balanced", "family"].includes(b.vibe)) errors.push(`${b.id}: invalid vibe ${b.vibe}`);
  if (/\/(fr|it)(\/|$)/i.test(b.url)) errors.push(`${b.id}: French/Italian URL not allowed: ${b.url}`);
  if (b.rating !== null && (b.rating < 1 || b.rating > 5)) errors.push(`${b.id}: invalid rating ${b.rating}`);
}

console.log(`Schema check: ${baths.length} baths, ${errors.length} errors`);
for (const e of errors) console.log("  ERROR:", e);

// Check HTTP status of all 62 official URLs (concurrency 8)
async function checkUrl(b) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(b.url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9,de;q=0.8",
      },
    });
    clearTimeout(timer);
    return { id: b.id, url: b.url, status: res.status, finalUrl: res.url };
  } catch (err) {
    clearTimeout(timer);
    return { id: b.id, url: b.url, status: 0, error: String(err.message || err) };
  }
}

const results = [];
for (let i = 0; i < baths.length; i += 8) {
  const chunk = baths.slice(i, i + 8);
  results.push(...await Promise.all(chunk.map(checkUrl)));
}

const bad = results.filter(r => r.status === 404 || r.status === 410 || r.status >= 500 || r.status === 0);
const blocked = results.filter(r => r.status === 403 || r.status === 406 || r.status === 429);
const ok = results.filter(r => r.status >= 200 && r.status < 400);
console.log(`URL check: ${ok.length} OK (2xx/3xx), ${blocked.length} bot-protected (403/429), ${bad.length} dead/404/error`);
for (const r of bad) console.log(`  BAD [${r.status}]: ${r.id} -> ${r.url} ${r.error || ""}`);
for (const r of blocked) console.log(`  BOT-GUARD [${r.status}]: ${r.id} -> ${r.url}`);

import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const LEAGUE_FILTER = process.env.LEAGUE_FILTER || "G5-Gold";
const DEBUG_HEADED = process.env.DEBUG_HEADED === "1";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars.");
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function sha256(s) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

// Results page uses "Excel serial date" in your sample (e.g., 45996.76042)
// Convert using the same origin you used in SQL: 1899-12-30
function excelSerialToTimestampString(serial) {
  const base = Date.UTC(1899, 11, 30); // 1899-12-30
  const ms = base + Number(serial) * 24 * 60 * 60 * 1000;

  const d = new Date(ms);

  // Format as "YYYY-MM-DD HH:MM:SS" (timestamp without timezone)
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function parseDateTime(val) {
  const s = String(val ?? "").trim();
  // If numeric (excel serial float)
  if (s && /^-?\d+(\.\d+)?$/.test(s)) return excelSerialToTimestampString(s);

  // Otherwise try to normalize common formats like "12-05-2025 06:15 PM" or "2026-01-31 04:30 PM"
  // We'll do a simple parse into a timestamp string; if this ever fails we can tighten it.
  const m = s.match(
    /^(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i
  );
  if (m) {
    let [_, mm, dd, yyyy, hh, min, ap] = m;
    mm = mm.padStart(2, "0");
    dd = dd.padStart(2, "0");
    hh = Number(hh);
    if (ap.toUpperCase() === "PM" && hh !== 12) hh += 12;
    if (ap.toUpperCase() === "AM" && hh === 12) hh = 0;
    const HH = String(hh).padStart(2, "0");
    return `${yyyy}-${mm}-${dd} ${HH}:${min}:00`;
  }

  // Fallback: last resort; store as-is by throwing (better than silently wrong)
  throw new Error(`Unrecognized Date & Time format: "${s}"`);
}

function extractScore(teamStr) {
  const m = String(teamStr ?? "").trim().match(/\((\d+)\)\s*$/);
  return m ? Number(m[1]) : 0;
}

function stripLeagueAndScore(teamStr, league) {
  const raw = String(teamStr ?? "").trim();

  // remove trailing "(##)"
  const noScore = raw.replace(/\s*\(\d+\)\s*$/, "");

  // remove league substring (like "G5-Gold") wherever it appears as a token
  const escapedLeague = league.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const noLeague = noScore.replace(new RegExp(`\\s*${escapedLeague}\\s*`, "g"), " ");

  // trim and normalize spaces
  return noLeague.replace(/\s+/g, " ").trim();
}

function enrichRow({ league, home_team, visiting_team, date_time }) {
  const home_score = extractScore(home_team);
  const visiting_score = extractScore(visiting_team);

  const home_team_alt = stripLeagueAndScore(home_team, league);
  const visiting_team_alt = stripLeagueAndScore(visiting_team, league);

  const total_points = home_score + visiting_score;
  const score_differential = Math.abs(home_score - visiting_score);

  const game_status = total_points > 0 ? "Final" : "To Be Played";

  const is_tie = total_points > 0 && home_score === visiting_score ? "Yes" : "No";

  const is_forfeit =
    total_points === 2 ? "Yes" : total_points > 2 ? "No" : "TBD";

  const home_team_result =
    game_status === "Final"
      ? home_score > visiting_score
        ? "Win"
        : home_score < visiting_score
        ? "Loss"
        : "Tie"
      : "TBD";

  const visiting_team_result =
    game_status === "Final"
      ? visiting_score > home_score
        ? "Win"
        : visiting_score < home_score
        ? "Loss"
        : "Tie"
      : "TBD";

  const winning_team_name =
    game_status === "Final" && is_tie === "No"
      ? home_score > visiting_score
        ? home_team_alt
        : visiting_team_alt
      : "TBD";

  const losing_team_name =
    game_status === "Final" && is_tie === "No"
      ? home_score < visiting_score
        ? home_team_alt
        : visiting_team_alt
      : "TBD";

  const winning_team_standings_points =
    game_status === "Final" && is_tie === "No" ? 3 : 0;

  const losing_team_standings_points =
    game_status === "Final" && is_tie === "No" && is_forfeit === "No"
      ? 1
      : game_status === "Final" && is_tie === "No" && is_forfeit === "Yes"
      ? 0
      : 0;

  const canonicalForHash = JSON.stringify({
    league,
    home_team_alt,
    visiting_team_alt,
    date_time,
  });

  return {
    league,
    home_team,
    visiting_team,
    date_time,

    home_team_alt,
    home_score,
    home_team_result,

    visiting_team_alt,
    visiting_score,
    visiting_team_result,

    score_differential,
    total_points,

    winning_team_name,
    winning_team_standings_points,

    losing_team_name,

    is_tie,
    is_forfeit,

    losing_team_standings_points,
    game_status,

    row_hash: sha256(canonicalForHash),
    ingested_at: new Date().toISOString(),
  };
}

async function scrapeResults() {
  const browser = await chromium.launch({
    headless: !DEBUG_HEADED,
    slowMo: DEBUG_HEADED ? 150 : 0,
  });
  const page = await browser.newPage();

  await page.goto("https://www.jbl-hoops.com/resultssearch", {
    waitUntil: "domcontentloaded",
  });

  // pick the select that contains the exact league option text
  const leagueSelectHandle = await page.evaluateHandle((leagueLabel) => {
    const selects = Array.from(document.querySelectorAll("select"));
    const match = selects.find((sel) =>
      Array.from(sel.options).some((o) => o.text.trim() === leagueLabel)
    );
    return match || null;
  }, LEAGUE_FILTER);

  const leagueSelect = leagueSelectHandle.asElement();
  if (!leagueSelect) throw new Error(`Could not find league select for "${LEAGUE_FILTER}"`);

  await leagueSelect.selectOption({ label: LEAGUE_FILTER });

  // Rule out “League selection not sticking”

const selected = await leagueSelect.evaluate(sel =>
  sel.selectedOptions?.[0]?.textContent?.trim() || ""
);
console.log("Selected league:", selected);

  // click Search and wait for results to render
const searchBtn = page.locator('button:has-text("Search"), input[value="Search"]').first();
await searchBtn.waitFor({ state: "visible", timeout: 30000 });

await Promise.allSettled([
  page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }),
  searchBtn.click(),
]);

await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(800);

  // Wait for a table containing the headers we expect
  const resultsTable = page
    .locator("table")
    .filter({ hasText: "Home Team" })
    .filter({ hasText: "Visiting Team" })
    .first();

  await resultsTable.waitFor({ state: "visible", timeout: 60000 });

  // Extract rows from the table body
  const rows = await resultsTable.evaluate(() => {
    const table = document.querySelectorAll("table");
    // choose the most relevant table by headers
    const pick = Array.from(table).find((t) => {
      const txt = t.innerText || "";
      return txt.includes("Home Team") && txt.includes("Visiting Team") && txt.includes("Date");
    });
    if (!pick) return [];

    const trs = Array.from(pick.querySelectorAll("tbody tr"));
    return trs.map((tr) => Array.from(tr.querySelectorAll("td")).map((td) => td.textContent.trim()));
  });

  await browser.close();

  // Expected columns based on the site: League | Home Team | Visiting Team | Date & Time
  return rows
    .filter((r) => r.length >= 4)
    .map((r) => ({
      league: r[0],
      home_team: r[1],
      visiting_team: r[2],
      date_time: parseDateTime(r[3]),
    }));
}

async function upsertResults(enrichedRows) {
  // Pull existing hashes to avoid re-inserting
  const { data: existing, error: exErr } = await supabase
    .from("jbl_results")
    .select("row_hash, home_team, visiting_team, date_time")
    .eq("league", LEAGUE_FILTER);

  if (exErr) throw exErr;

  const existingMap = new Map(existing.map((r) => [r.row_hash, r]));
  const inserts = [];
  const updates = [];
  const changelog = [];

  for (const r of enrichedRows) {
    const prev = existingMap.get(r.row_hash);

    // If hash is stable key (league + alt team names + date_time),
    // the "Final" update will be an UPDATE (scores change) not a new hash.
    // But our current hash uses only league + alt names + date_time, so score changes keep same hash.
    if (!prev) {
      inserts.push(r);
      changelog.push({ row_hash: r.row_hash, change_type: "insert", before: null, after: r });
    } else {
      // If something changed, upsert will update; we log updates by comparing canonical fields
      // We’ll compare the computed fields most likely to change (scores/status)
      const mightChange =
        prev.home_team !== r.home_team ||
        prev.visiting_team !== r.visiting_team ||
        String(prev.date_time) !== String(r.date_time);

      if (mightChange) {
        updates.push(r);
        changelog.push({ row_hash: r.row_hash, change_type: "update", before: prev, after: r });
      }
    }
  }

  // Upsert inserts + updates
  if (inserts.length || updates.length) {
    const { error: upErr } = await supabase
      .from("jbl_results")
      .upsert([...inserts, ...updates], { onConflict: "row_hash" });
    if (upErr) throw upErr;
  }

  if (changelog.length) {
    const { error: logErr } = await supabase.from("jbl_results_changelog").insert(changelog);
    if (logErr) throw logErr;
  }

  console.log({
    league: LEAGUE_FILTER,
    scraped: enrichedRows.length,
    inserted: inserts.length,
    updated: updates.length,
  });
}

async function main() {
  const scraped = await scrapeResults();
  const enriched = scraped.map(enrichRow);
  await upsertResults(enriched);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

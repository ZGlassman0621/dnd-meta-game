/**
 * The adventure library: documents read into outlines, kept to build campaigns from
 * (docs/pm/campaign-seed-ingestion, 2026-11-30).
 *
 * An outline is stored whole or not at all, with its secrets in a table of their
 * own that only a campaign build reads. The document is not kept. A campaign holds
 * its own rows and no reference to the outline it came from, so deleting one here
 * touches nothing that has been built.
 */
import { createHash } from 'node:crypto';
import db, { dbAll, dbGet, dbRun } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { listModels } from './llm.js';
import { modelFor } from './localModels.js';
import { IngestError, cleanDocument, extractOutline, extractSummary } from './adventureExtractService.js';
import { compileOutline, validateOutline } from './campaignBuilder/outlineFormat.js';
import { proseHashes } from './campaignBuilder/senseChecks.js';

/** A library adventure's key in the New Campaign list. */
export const LIBRARY_PREFIX = 'library:';
export const MAX_PDF_BYTES = 20 * 1024 * 1024;

const sha = (text) => createHash('sha256').update(text).digest('hex');

/** The text of an uploaded document: a PDF, or plain text. Pages stay apart. */
export async function documentText({ buffer, filename = '' }) {
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    if (buffer.includes(0)) throw new IngestError('document_unreadable', `${filename || 'this file'} is neither a PDF nor plain text`);
    return buffer.toString('utf8');
  }
  let pages;
  try {
    const { extractText, getDocumentProxy } = await import('unpdf');
    pages = (await extractText(await getDocumentProxy(new Uint8Array(buffer)), { mergePages: false })).text;
  } catch (e) {
    console.warn('[adventure library] PDF could not be read:', e.message);
    throw new IngestError('document_unreadable', `${filename || 'this PDF'} could not be read`);
  }
  if (!pages.join('').trim()) throw new IngestError('document_unreadable', `${filename || 'this PDF'} has no text in it (it may be a scan)`);
  return pages.join('\f');
}

async function logIngest({ source, digest, chars, ok, code = null, ms, telemetry = null, failures = [] }) {
  const name = modelFor('extractor');
  const found = (await listModels()).find((m) => m.name === name || m.model === name);
  await dbRun(
    `INSERT INTO library_ingest_log (source, source_sha256, source_chars, ok, code, model, model_digest, ms, detail_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [source, digest, chars, ok ? 1 : 0, code, name, found?.digest || null, ms, JSON.stringify({ ...(telemetry ? extractSummary(telemetry) : {}), left: failures.map((f) => f.code) })],
  ).catch((e) => console.warn('[adventure library] ingest log failed:', e.message));
}

/**
 * Read a document into the library. Returns the stored entry; throws IngestError,
 * by name, with nothing stored.
 */
export async function ingestDocument({ text, source, levels = null, ask }) {
  const started = Date.now();
  const name = String(source || '').replace(/[^\w .,'()&-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled document';
  const body = cleanDocument(text);
  const digest = sha(body);
  const log = (rest) => logIngest({ source: name, digest, chars: body.length, ms: Date.now() - started, ...rest });
  try {
    const twin = await dbGet('SELECT name FROM library_outlines WHERE source_sha256 = ?', [digest]);
    if (twin) throw new IngestError('already_in_library', `this document is in the library already, as "${twin.name}"`);
    const { outline, secrets, telemetry } = await extractOutline({ text: body, source: name, levels, seed: digest, ...(ask ? { ask } : {}) });
    const id = await storeOutline({ outline, secrets, digest, chars: body.length, prose: proseHashes(body) });
    await log({ ok: true, telemetry });
    return { ...(await libraryEntry(id)), summary: extractSummary(telemetry) };
  } catch (e) {
    await log({ ok: false, code: e.code || 'error', telemetry: e.telemetry, failures: e.failures });
    throw e;
  }
}

/** Keep one validated outline and its secrets: both or neither. */
export async function storeOutline({ outline, secrets = [], digest, chars, prose = [] }) {
  const judged = validateOutline(outline, { secrets });
  if (!judged.pass) throw new IngestError(judged.failures[0].code, judged.failures[0].message, judged.failures);
  const tx = await db.transaction('write');
  try {
    const r = await tx.execute({
      sql: `INSERT INTO library_outlines (name, source, source_sha256, source_chars, era_tags_json, region_tags_json, level_min, level_max, chapter_count, outline_json, prose_hashes_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      args: [outline.name, outline.source, digest, chars, JSON.stringify(outline.eraTags), JSON.stringify(outline.regionTags), outline.levelBand.min, outline.levelBand.max, JSON.stringify(outline), JSON.stringify(prose)],
    });
    const id = Number(r.lastInsertRowid);
    for (const s of secrets) await tx.execute({ sql: 'INSERT INTO library_secrets (outline_id, holder, tier, secret_text) VALUES (?, ?, ?, ?)', args: [id, s.holder, s.tier, s.text] });
    await tx.commit();
    return id;
  } catch (e) {
    await tx.rollback();
    if (/UNIQUE/i.test(e.message)) throw new IngestError('already_in_library', 'this document is in the library already');
    throw e;
  }
}

const ENTRY = 'id, name, source, era_tags_json, region_tags_json, level_min, level_max, chapter_count, outline_json, ingested_at';
const entryOf = (row) => ({
  id: row.id, key: `${LIBRARY_PREFIX}${row.id}`, name: row.name, title: row.name, source: row.source, description: safeParse(row.outline_json, {}).gist || '',
  eraTags: safeParse(row.era_tags_json, []), regionTags: safeParse(row.region_tags_json, []),
  levelBand: { min: row.level_min, max: row.level_max }, chapters: row.chapter_count, ingestedAt: row.ingested_at, library: true,
});

/** The library as the page lists it. Nothing of what is in an adventure but its gist. */
export async function listLibrary() {
  return (await dbAll(`SELECT ${ENTRY} FROM library_outlines ORDER BY name, id`)).map(entryOf);
}

export async function libraryEntry(id) {
  const row = await dbGet(`SELECT ${ENTRY} FROM library_outlines WHERE id = ?`, [id]);
  return row ? entryOf(row) : null;
}

/** Remove an outline and its secrets. What was built from it stands. */
export async function deleteLibraryOutline(id) {
  await dbRun('DELETE FROM library_secrets WHERE outline_id = ?', [id]);
  return Number((await dbRun('DELETE FROM library_outlines WHERE id = ?', [id])).changes) > 0;
}

/** The build plan of a library adventure by its key, or null. Judged again: what is stored is not trusted. */
export async function libraryPlan(key) {
  if (!String(key).startsWith(LIBRARY_PREFIX)) return null;
  const id = Number(String(key).slice(LIBRARY_PREFIX.length));
  const row = Number.isInteger(id) ? await dbGet('SELECT * FROM library_outlines WHERE id = ?', [id]) : null;
  if (!row) return null;
  const outline = safeParse(row.outline_json, null);
  const secrets = (await dbAll('SELECT holder, tier, secret_text FROM library_secrets WHERE outline_id = ? ORDER BY id', [id])).map((s) => ({ holder: s.holder, tier: s.tier, text: s.secret_text }));
  const judged = validateOutline(outline, { secrets });
  if (!judged.pass) throw new IngestError(judged.failures[0].code, judged.failures[0].message, judged.failures);
  return compileOutline(outline, { key, secrets, prose: safeParse(row.prose_hashes_json, []) });
}

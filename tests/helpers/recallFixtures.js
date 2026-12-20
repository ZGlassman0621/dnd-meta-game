/**
 * Disposable row-built campaigns for the recall tests and the live probe. The
 * names are fixtures: none of this is seed data or product data, and every
 * campaign and character is TEST_-prefixed.
 */
import { dbAll, dbGet, dbRun } from '../../server/database.js';
import { seedTurnFixture } from './llmHarness.js';

const C = await import('../../server/services/campaignChapterService.js');
const L = await import('../../server/services/campaignLedgerService.js');
const { buildCampaign, templateFill } = await import('../../server/services/campaignBuildService.js');
const { advanceDays } = await import('../../server/services/scheduleService.js');
const { BREWERY } = await import('../../server/data/campaignOutlines/brewery.js');

export const HOME = "Wizard's Tower Brewing Co.";

const CASTS = {
  dawn: {
    names: ['Sister Elaine Corvus', 'Jakob', 'Garrick', 'Mara', 'Marcus Hale', 'Marcus Dunn'],
    secrets: {
      Jakob: ['Bears a blade reforged from starmetal.', 'the sword', 'Covers the hilt and talks of the weather.'],
      Mara: ['Was born Ysolde Vaunce and lives under another name.', 'where they grew up', 'Turns the question back.'],
    },
  },
  fresh: {
    names: ['Ilsa Venn', 'Bram Teller', 'Corin Ashby'],
    secrets: { 'Corin Ashby': ['Is heir to the bellfounder of Easting.', 'their family', 'Finds work to do.'] },
  },
  // life-fact-changes: lives that change, and people positioned (or not) to tell of it.
  life: { names: ['Jakob', 'Garrick', 'Ilsa', 'Lyra', 'Wren', 'Tam Reed'], secrets: {} },
  // life-fact-changes Part 2: oblique masks over secrets of a person's own life.
  oblique: {
    names: ['Jakob', 'Wenna', 'Garrick'],
    secrets: {
      Jakob: ['Lost his wife Edda in the blaze that took their house.', 'the old fire', 'Goes quiet and stirs the hearth.'],
      Wenna: ['Left her infant daughter at a temple door one winter.', 'the winter road', 'Talks about the weather instead.'],
    },
  },
};
const ROLES = ['patron', 'rival', 'ally', 'guide', 'neutral', 'neutral'];

function outlineFor({ names, secrets }) {
  const o = structuredClone(BREWERY);
  const one = o.outline.chapters[1];
  one.counts.people = names.length;
  // Only a person above the surface tier can hold a secret.
  one.people = names.map((name, i) => ({ role: ROLES[i], name, agendaTier: secrets[name] ? 'minor' : 'surface' }));
  // The book's own people are replaced by this cast, and their facts go with them.
  const people = o.facts[1].people = {};
  for (const name of names) {
    const s = secrets[name];
    people[name] = { place: HOME, ...(s ? { secret: { text: s[0], mask: { topic: s[1], behavior: s[2] }, evidence: null, deathbed: false, confess: null } } : {}) };
  }
  return o;
}

/** `made` collects the fixtures for purgeFixtures. */
export function recallFixtures(made) {
  async function make(prefix, cast) {
    const f = await seedTurnFixture(dbRun, { prefix, hp: 30, maxHp: 30 });
    made.push(f);
    await dbRun("UPDATE characters SET level = 1, ability_scores = ?, gold_gp = 5, inventory = '[]' WHERE id = ?", [JSON.stringify({ str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 10 }), f.characterId]);
    await buildCampaign({ campaignId: f.campaignId, characterId: f.characterId, outline: outlineFor(cast), seed: `${prefix}-seed`, fill: templateFill, year: 1374, region: 'Test Vale' });
    f.npc = Object.fromEntries((await dbAll('SELECT name, npc_id FROM chapter_people WHERE campaign_id = ?', [f.campaignId])).map((p) => [p.name, Number(p.npc_id)]));
    f.secret = (name) => dbGet('SELECT * FROM campaign_secrets WHERE campaign_id = ? AND npc_id = ?', [f.campaignId, f.npc[name]]);
    f.join = async (name) => {
      await dbRun(`INSERT INTO companions (npc_id, recruited_by_character_id, status) VALUES (?, ?, 'active')`, [f.npc[name], f.characterId]);
      await L.syncLedger(f.campaignId);
    };
    f.leave = async (name) => {
      await dbRun(`UPDATE companions SET status = 'dismissed' WHERE npc_id = ? AND recruited_by_character_id = ?`, [f.npc[name], f.characterId]);
      await L.syncLedger(f.campaignId);
    };
    /** Put people of the chapter in one of its places. */
    f.move = async (names, placeName) => {
      const chapter = await C.currentChapter(f.campaignId);
      const place = await dbGet('SELECT id FROM chapter_places WHERE chapter_id = ? AND name = ?', [chapter.id, placeName]);
      if (!place) throw new Error(`fixture: no place "${placeName}"`);
      for (const name of names) await dbRun('UPDATE chapter_people SET place_id = ? WHERE chapter_id = ? AND npc_id = ?', [place.id, chapter.id, f.npc[name]]);
    };
    f.pass = (days) => advanceDays(days, { campaignId: f.campaignId, reason: 'rest_long' });
    f.newSession = async () => {
      await dbRun("UPDATE dm_sessions SET status = 'completed' WHERE character_id = ?", [f.characterId]);
      await L.syncLedger(f.campaignId);
      f.sessionId = Number((await dbRun("INSERT INTO dm_sessions (character_id, title, status, messages) VALUES (?, ?, 'active', '[]')", [f.characterId, `${prefix} Session 2`])).lastInsertRowid);
      await L.syncLedger(f.campaignId);
    };
    f.finishMain = async () => {
      await dbRun("UPDATE chapter_places SET cleared = 1, entered = 1 WHERE campaign_id = ? AND name = 'Beer Cellar'", [f.campaignId]);
      await C.enterPlace(f.campaignId, HOME);
    };
    f.nextChapter = async () => {
      const q = await dbGet("SELECT id FROM chapter_quests WHERE campaign_id = ? AND kind = 'main'", [f.campaignId]);
      await C.acceptQuest(f.campaignId, q.id);
      await f.finishMain();
      const out = await C.advanceChapter(f.campaignId, { fill: templateFill });
      if (!out.success) throw new Error(`fixture: chapter 2 did not build: ${out.reason}`);
    };
    return f;
  }
  return { HOME, dawn: (prefix) => make(prefix, CASTS.dawn), fresh: (prefix) => make(prefix, CASTS.fresh), life: (prefix) => make(prefix, CASTS.life), oblique: (prefix) => make(prefix, CASTS.oblique) };
}

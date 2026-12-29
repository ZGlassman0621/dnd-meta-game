/**
 * The world's people, put in it at boot (docs/pm/seeded-people, Zach 2026-12-29; migration 153). On its own so
 * that server/database.js can call it without loading the game. Their life is seededPeopleService.js.
 */
import { DEALT_AGENDAS, SEEDED_PEOPLE } from '../data/seededPeople.js';
import { roll } from '../utils/rng.js';
import { agendaTierForRoll } from './campaignBuilder/catalogs.js';

/** At boot: a row for everybody who has none, with the end of their life and what they hide rolled once. */
export async function seedPeople(db) {
  const there = new Set((await db.execute('SELECT key FROM seeded_people')).rows.map((r) => r.key));
  for (const p of SEEDED_PEOPLE.filter((x) => !there.has(x.key))) {
    const share = 74 + roll(36, 1, { reason: `the years of ${p.name}` }).total; // 75 to 110 in 100 of their kind's
    const dies = Math.max(p.from + 10, p.from - p.age + Math.round((p.span * share) / 100));
    const tier = agendaTierForRoll(roll(100, 1, { reason: `what ${p.name} hides` }).total);
    const deck = DEALT_AGENDAS.filter((a) => a.tier === tier);
    const agenda = deck.length ? deck[roll(deck.length, 1, { reason: `which it is, for ${p.name}` }).total - 1].key : null;
    await db.execute({ sql: 'INSERT OR IGNORE INTO seeded_people (key, name, dies_year, agenda_tier, agenda_key) VALUES (?, ?, ?, ?, ?)', args: [p.key, p.name, dies, tier, agenda] });
  }
}

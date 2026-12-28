/**
 * The organizations of the Realms a past can lead back to, and the year each was
 * founded (arcana-backgrounds; dates approved by Zach 2026-12-27). The creator and the
 * server both read this. Negative years are before Dalereckoning. Its dates are Zach's
 * list: never add a remembered one, and never print a year to the player.
 *
 * A theme names its organization by id (`organization` in server/data/themes.js). It
 * means they were taught there, never that they belong to it.
 */
export const ORGANIZATIONS = [
  { id: 'covenant_of_the_grave', name: 'the Covenant of the Grave', founded: -2400 },
  { id: 'bringers_of_cosmic_dawn', name: 'the Bringers of Cosmic Dawn', founded: -1200 },
  { id: 'horizon_weavers', name: 'the Horizon Weavers', founded: -800 },
  { id: 'sheltering_hands', name: 'the Sheltering Hands', founded: 820 },
  { id: 'ninth_quill', name: 'the Ninth Quill', founded: 940 },
  { id: 'crucible_keepers', name: 'the Crucible Keepers', founded: 1150 },
  { id: 'bejeweled_conclave', name: 'the Bejeweled Conclave', founded: 1320 },
  { id: 'seers_of_sea_and_sky', name: 'the Seers of Sea and Sky', founded: 1445 },
  { id: 'phantasmic_circus', name: 'the Phantasmic Circus', founded: 1455 },
]

const byId = new Map(ORGANIZATIONS.map((o) => [o.id, o]))

/** Is it there in that year? The founding year counts. One not on the list, or no year yet, is not there. */
export const organizationThere = (id, year) => Number.isInteger(year) && byId.has(id) && byId.get(id).founded <= year

/** Can this theme be somebody's past in that year? A theme with no organization always can. */
export const themeThere = (theme, year) => !theme?.organization || organizationThere(theme.organization, year)

/** The themes to offer. `held` is the theme a finished character already has: it stays theirs. */
export const themesIn = (themes, year, held = null) => (themes || []).filter((t) => t.id === held || themeThere(t, year))

/** The plain words for a past nobody could have had. */
export const nobodyTaught = (theme) => `No one has heard of ${byId.get(theme?.organization)?.name || 'those teachers'}. Choose another theme.`

/**
 * The roster (design board 1): a card for every finished character, a dashed
 * card for every one still being written, and the way to begin another.
 *
 *   - An active card opens that character's home.
 *   - A 'creating' card resumes the draft in the creator.
 *   - "Begin a new character" opens a blank creator.
 *
 * Prelude characters never reach here: HomeFlow leaves them out.
 */
export default function HomeScreenV2({ characters = [], onNew, onOpenCharacter, onEditCharacter }) {
  return (
    <main>
      <h1>Your characters</h1>
      <p className="lede">Each one lives in the same Realms. Pick one to go on with their story.</p>
      <div className="charlist">
        {characters.map(c => (
          <CharacterCard key={c.id} character={c} onClick={() => onOpenCharacter(c)} onEditCharacter={onEditCharacter} />
        ))}
        <button type="button" className="charcard create" onClick={onNew} aria-label="Create a new character">
          <span className="plus" aria-hidden="true">+</span>
          <span className="label-big">Begin a new character</span>
          <span className="sub">Every new story opens at A Most Potent Brew.</span>
        </button>
      </div>
    </main>
  )
}

function CharacterCard({ character, onClick, onEditCharacter }) {
  const { state } = character
  const inProgress = state !== 'active'
  // Edit is a SIBLING of the card button, never nested inside it: a button in
  // a button is invalid HTML and would hijack the click that opens the card.
  return (
    <div className="charslot">
      <button type="button" className={`charcard ${inProgress ? 'in-progress' : ''}`} onClick={onClick}>
        <span className="portrait">
          {character.avatar ? <img src={character.avatar} alt="" /> : inProgress ? 'No portrait yet' : character.glyph}
        </span>
        <span className="body">
          <span className="name">{character.name || '(unnamed)'}</span>
          <span className="meta">{composeMeta(character)}</span>
          <span className="blurb">{composeBlurb(character)}</span>
          {character.last && <span className="meta">Last seen: <span>{character.last}</span></span>}
          <span className="tbtn">{inProgress ? 'Resume' : 'Continue'}</span>
        </span>
      </button>
      {state === 'active' && onEditCharacter && (
        <button
          type="button"
          className="tbtn ghost small edit"
          aria-label={`Edit ${character.name || 'character'} in the creator`}
          title="Edit this character. Species, class, and subclass cannot be changed. Level, experience, belongings, and gold stay as they are."
          onClick={(e) => { e.stopPropagation(); onEditCharacter(character) }}
        >
          Edit
        </button>
      )}
    </div>
  )
}

/** Only what has been filled in: a draft with just a species still reads cleanly. */
function composeMeta(c) {
  const parts = [c.race_label, c.theme_label, c.class_label, c.state === 'active' && c.level ? `Level ${c.level}` : null].filter(Boolean)
  if (c.state !== 'active') parts.unshift('Being written')
  return parts.join(' · ')
}

function composeBlurb(c) {
  if (c.state !== 'active') return 'Every choice so far is kept. Pick up where you left off.'
  return `${c.campaign ? `In ${c.campaign}.` : c.inCampaign ? 'Their campaign is under way.' : 'Not in a campaign yet.'}`
}

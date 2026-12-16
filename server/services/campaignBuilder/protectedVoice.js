/**
 * The model's voice on a protected factual turn (docs/pm/invention-fix, 2026-12-16).
 * The engine states the facts. What the model wrote may stay around them only when it
 * is plainly gesture, mood, weather or light. Pure: no model, no database.
 *
 * It is an allow-list, sentence by sentence, because an invention can be made of any
 * words at all ("forged from a wrecked carriage"): a sentence holding a word that is
 * not known to be colour is cut. A sentence that touches the topic, names somebody, or
 * gives a time or a sum throws the whole voice away. Cutting is the safe failure: the
 * cost is a plainer reply, never a wrong fact.
 */
const words = (text) => new Set(text.split(/\s+/).filter(Boolean));

/** Words that move a body, a face, the air or the light, and the little words that join them. */
const COLOUR = words(`
a an the and but then as while with at to of for from on by near over under across into out up down back away off again still softly slowly quietly quickly briefly gently
for a moment beat pause long short little slight small deep low soft warm cool cold dim bright pale dark faint quiet still heavy light easy careful thoughtful tired wry plain
he she they his her their them him you your i my me we
looks look glances glance meets watches watch turns turn tilts tilt nods nod shakes shake shrugs shrug sighs sigh smiles smile frowns frown grins grin laughs laugh
pauses pause hesitates hesitate waits wait leans lean sits sit stands stand shifts shift settles settle folds fold crosses cross rubs rub scratches scratch taps tap drums drum
sets set lifts lift lowers lower raises raise reaches reach draws draw takes take puts put wipes wipe turns rolls roll clears clear exhales exhale breathes breathe
considers consider thinks think blinks blink squints squint nudges nudge traces trace swirls swirl sips sip studies study offers offer gives give falls fall goes go comes come
catches catch glints glint gleams gleam flickers flicker flashes flash dances dance crackles crackle creaks creak drips drip patters patter rattles rattle hums hum drifts drift fills fill
head eyes eye gaze brow brows face mouth lips hand hands finger fingers thumb arm arms shoulder shoulders chin jaw throat voice breath
shrug nod smile frown sigh glance look silence moment way
rain wind sun moon candle candlelight lamp lamplight fire firelight hearth embers smoke shadow shadows air dust morning evening sunlight
table chair bench stool window windows shutters door floor roof wall room mug cup bowl plate tankard cloth
blade sword dagger
one once twice another other some few single almost imperceptible slightly neatly steadily heavily nearly
yours hers mine within before toward towards behind beside between around along onto upon
moving moves move settling settles resting rests rest remaining remains remain standing stands leaning leans watching
meeting lingering crossing folded folds tightening tightens straightens straighten shifting furrows furrow offers offering
maintains maintain keeping keeps keep fixed fixing waiting waits inspecting inspects looking turning nodding
weight paces pace sleeves sleeve belt apron collar habit cloak boots chest knees lap posture stance brows features
expression mask reserve composed composure polite neutral unreadable thoughtfulness hesitation acknowledgment
silent silence still stillness quiet steady slow tight firm relaxed calm serious grave solemn measured patient guarded
question answer words room counter barrel barrels vats vat crate crates
in against nearby though only just loosely empty quite perfectly firmly casually momentarily
deliberate returning listens listening stack trestle smirk side sides edge corner center position line row front above
clasped crossed folding drifting adjusts adjusting stops stopping movement movements response rhythm follows hangs hang holds holding
sharp formal deepens deepening singular practiced fabric incline subtle reserved flickering narrowing lipped fraction knowing brief neutrality
weary steam robes rafters beam beams tall thin flat straight upright stiff rigid hips motes sacks tavern distant workbench
acknowledgement expectant observant professional impassive serene enigmatic comfortable analytical poise focus intensity caution irritation impatience calculation
hardening wiping furrowing hovering swirling tilting scanning observing relaxing unblinking flicking letting continues curling considering searching stares tracing weighing curt handle twitch facing bustle
`);

/** The only things the model may put in somebody's mouth: noises and fillers. */
const FILLERS = words('hm hmm mm ah oh eh well now then so right aye huh let me think see hah heh mmm um er friend strange question you ask a the that some time ago while back');

const NUMBER = '(?:\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|few|several|couple|dozen)';
const UNIT = '(?:days?|nights?|weeks?|tendays?|months?|years?|hours?|winters?|summers?|gold|silver|copper|platinum|coins?|crowns?|pieces?|gp|sp|cp)';
const QUANTITY = new RegExp(`\\d|\\b${NUMBER}\\b[\\s-]+(?:\\w+\\s+)?${UNIT}\\b|\\b(?:tomorrow|yesterday|tonight|today|fortnight|midsummer|midwinter)\\b`, 'i');
/** The one loose phrase that is good roleplay when no date was asked for. */
const LOOSE_TIME = /\b(?:some time ago|a while (?:back|ago))\b/gi;
/** Material, maker, history, custody, relationship. */
const HISTORY = /\b(?:was|were|been|had|made|forged|reforged|carved|built|crafted|born|bought|found|stolen|gave|given|got|owned|belong\w*|inherit\w*|steel|iron|silver|gold|starmetal|wood|bone|stone|blackened|ancient|old|dwarven|elven|father|mother|brother|sister|son|daughter|years?|ago|since|never|used to)\b/i;
/** A head shaken against an engine "yes" would deny it. */
const DENIES = /\bshak\w*\b[^.]*\bhead\b|\bhead\b[^.]*\bshak\w*/i;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text, term) => new RegExp(`(?<![\\p{L}])${escape(term)}(?:['’]s)?(?![\\p{L}])`, 'iu').test(text);
const wordsOf = (text) => (String(text).toLowerCase().match(/\p{L}+(?:['’]\p{L}+)?/gu) || []).map((w) => w.replace(/['’]s$/, ''));

/** A generic weapon catching the light is colour even when a sword is the subject. */
const SHINE = /\b(?:catch(?:es)?|glint(?:s)?|gleam(?:s)?|flash(?:es)?)\b/i;
const PROPS = words('blade sword dagger');

/** Narration cut into sentences, and each quotation kept whole. */
function pieces(text) {
  const out = [];
  for (const part of String(text).split(/(["“][^"”]*["”])/)) {
    if (/^["“]/.test(part)) out.push({ speech: true, text: part });
    else for (const s of part.match(/[^.!?…\n]+[.!?…]*/g) || []) if (/\p{L}|\d/u.test(s)) out.push({ speech: false, text: s.trim() });
  }
  return out;
}

/**
 * Judge the model's voice.
 *
 * @param {string} voice   the reply, markers stripped
 * @param {object} input
 *   terms    words of the protected topic (names, the object, the mask's subject)
 *   speakers names of those speaking, which the voice may use
 *   others   every other known name
 * @returns {{ voice: string, outcome: 'pass'|'trimmed'|'discarded', reasons: string[] }}
 */
export function judgeVoice(voice, { terms = [], speakers = [], others = [], affirms = false } = {}) {
  const own = new Set(speakers.flatMap((n) => wordsOf(n)));
  const kept = [];
  const reasons = new Set();
  const touches = new Set();
  const plain = String(voice || '').replace(/[*_#>]/g, '');
  for (const piece of pieces(plain)) {
    const text = piece.text.replace(LOOSE_TIME, ' ');
    const said = wordsOf(text).filter((w) => !own.has(w));
    const topic = terms.filter((t) => !own.has(t.toLowerCase()) && mentions(text, t));
    const shine = !piece.speech && topic.length > 0 && topic.every((t) => PROPS.has(t.toLowerCase())) && SHINE.test(text) && said.every((w) => COLOUR.has(w));
    if (QUANTITY.test(text)) touches.add('quantity_or_date');
    else if (topic.length && !shine) touches.add('topic');
    else if (others.some((n) => !own.has(n.toLowerCase()) && mentions(text, n))) touches.add('names_somebody');
    else if (affirms && DENIES.test(text)) reasons.add('denies_the_core');
    else if (HISTORY.test(text) && piece.speech) touches.add('history_or_material');
    else if (HISTORY.test(text)) reasons.add('history_or_material');
    else if (piece.speech ? wordsOf(piece.text).every((w) => FILLERS.has(w)) : said.every((w) => COLOUR.has(w))) kept.push(piece.text);
    else reasons.add(piece.speech ? 'speech' : 'unknown_words');
  }
  if (touches.size) return { voice: '', outcome: 'discarded', reasons: [...touches, ...reasons] };
  if (!reasons.size) return { voice: kept.join(' '), outcome: 'pass', reasons: [] };
  return { voice: kept.join(' '), outcome: kept.length ? 'trimmed' : 'discarded', reasons: [...reasons] };
}

/**
 * D&D 5e Conditions & Status Effects
 * Used for in-session condition tracking UI
 */

export const CONDITIONS = {
  blinded: {
    name: 'Blinded',
    description: 'The world has gone dark. Cannot see, and fails any check that needs sight. Attacks against have Advantage; attacks made have Disadvantage.',
    color: '#6b7280',
    autoClear: ['long_rest'],
    category: 'sensory'
  },
  charmed: {
    name: 'Charmed',
    description: 'Under another’s sway. Cannot attack the charmer, who has Advantage on social checks against the charmed.',
    color: '#ec4899',
    autoClear: ['long_rest', 'combat_end'],
    category: 'mental'
  },
  deafened: {
    name: 'Deafened',
    description: 'The world has gone silent. Cannot hear, and fails any check that needs hearing.',
    color: '#6b7280',
    autoClear: ['long_rest'],
    category: 'sensory'
  },
  silenced: {
    name: 'Silenced',
    description: 'Unable to make a sound: gagged, or inside magical silence. No spell with a verbal component can be cast.',
    color: '#6b7280',
    autoClear: ['long_rest'],
    category: 'sensory'
  },
  hands_bound: {
    name: 'Hands Bound',
    description: 'Wrists tied or held. No spell with a somatic or material component can be cast.',
    color: '#ef4444',
    autoClear: [],
    category: 'movement'
  },
  slowed: {
    name: 'Slowed',
    description: 'Speed halved, no reactions, and an action or a bonus action each turn, not both.',
    color: '#3b82f6',
    autoClear: ['combat_end'],
    category: 'movement'
  },
  outlined: {
    name: 'Outlined',
    description: 'Lit by faerie fire: attacks against them have advantage.',
    color: '#a855f7',
    autoClear: ['combat_end'],
    category: 'sensory'
  },
  baned: {
    name: 'Baned',
    description: 'Takes 1d4 off attack rolls and saving throws.',
    color: '#ef4444',
    autoClear: ['combat_end'],
    category: 'mental'
  },
  disrupted: {
    name: 'Disrupted',
    description: 'Disadvantage on Constitution saves to keep Concentration.',
    color: '#a855f7',
    autoClear: ['combat_end'],
    category: 'mental'
  },
  doubting: {
    name: 'Doubting',
    description: 'Disadvantage on attack rolls, ability checks and saving throws.',
    color: '#a855f7',
    autoClear: ['combat_end'],
    category: 'mental'
  },
  hobbled: {
    name: 'Hobbled',
    description: 'Speed halved, and cannot Dash.',
    color: '#3b82f6',
    autoClear: ['combat_end'],
    category: 'movement'
  },
  withered: {
    name: 'Withered',
    description: 'Takes 1d6 off damage rolls.',
    color: '#ef4444',
    autoClear: ['combat_end'],
    category: 'physical'
  },
  wracked: {
    name: 'Wracked',
    description: 'Speed 10 feet at most, Disadvantage except on Constitution saves, and must make a Constitution save to cast a spell.',
    color: '#ef4444',
    autoClear: ['combat_end'],
    category: 'physical'
  },
  stilled: {
    name: 'Stilled',
    description: 'Speed 0.',
    color: '#ef4444',
    autoClear: ['combat_end'],
    category: 'physical'
  },
  banished: {
    name: 'Banished',
    description: 'Gone to a harmless elsewhere: nothing can reach it, and it can reach nothing.',
    color: '#ef4444',
    autoClear: ['combat_end'],
    category: 'physical'
  },
  warded: {
    name: 'Warded',
    description: 'Others have Disadvantage on attack rolls against them.',
    color: '#3b82f6',
    autoClear: ['combat_end'],
    category: 'sensory'
  },
  commanded: {
    name: 'Commanded',
    description: 'Spends the turn obeying the word spoken to them.',
    color: '#a855f7',
    autoClear: ['combat_end'],
    category: 'mental'
  },
  frightened: {
    name: 'Frightened',
    description: 'Gripped by fear. Disadvantage on ability checks and attacks while the source of fear is in line of sight. Cannot willingly move closer to it.',
    color: '#a855f7',
    autoClear: ['long_rest', 'combat_end'],
    category: 'mental'
  },
  grappled: {
    name: 'Grappled',
    description: 'Held fast. Speed becomes 0. Ends if the grappler is Incapacitated or the two are forced apart.',
    color: '#ef4444',
    autoClear: ['combat_end'],
    category: 'movement'
  },
  incapacitated: {
    name: 'Incapacitated',
    description: 'Unable to act. Cannot take actions or reactions.',
    color: '#1f2937',
    autoClear: ['long_rest'],
    category: 'incapacitation'
  },
  invisible: {
    name: 'Invisible',
    description: 'Hidden from every eye. Cannot be seen without magic or a special sense. Attacks made have Advantage; attacks against have Disadvantage.',
    color: '#06b6d4',
    autoClear: ['long_rest'],
    category: 'sensory'
  },
  paralyzed: {
    name: 'Paralyzed',
    description: 'Locked rigid. Incapacitated, unable to move or speak. Strength and Dexterity saves automatically fail. Attacks against have Advantage, and melee hits are automatically critical.',
    color: '#dc2626',
    autoClear: ['long_rest'],
    category: 'incapacitation'
  },
  petrified: {
    name: 'Petrified',
    description: 'Turned to stone. Weighs ten times as much and does not age. Incapacitated and unaware. Resistance to all damage; immune to poison and disease.',
    color: '#78716c',
    autoClear: [],
    category: 'incapacitation'
  },
  poisoned: {
    name: 'Poisoned',
    description: 'Sick with venom. Disadvantage on attack rolls and ability checks.',
    color: '#22c55e',
    autoClear: ['long_rest'],
    category: 'other'
  },
  prone: {
    name: 'Prone',
    description: 'Down on the ground. Disadvantage on attack rolls. Melee attacks against have Advantage; ranged attacks against have Disadvantage. Rising takes half of movement.',
    color: '#f59e0b',
    autoClear: ['combat_end'],
    category: 'movement'
  },
  restrained: {
    name: 'Restrained',
    description: 'Bound or entangled. Speed becomes 0. Attacks made have Disadvantage; attacks against have Advantage. Disadvantage on Dexterity saves.',
    color: '#ef4444',
    autoClear: ['combat_end'],
    category: 'movement'
  },
  stunned: {
    name: 'Stunned',
    description: 'Reeling. Incapacitated, unable to move, and able to speak only falteringly. Strength and Dexterity saves automatically fail. Attacks against have Advantage.',
    color: '#eab308',
    autoClear: ['combat_end'],
    category: 'incapacitation'
  },
  unconscious: {
    name: 'Unconscious',
    description: 'Lost to the world. Incapacitated and unaware, unable to move or speak. Drops whatever is held and falls Prone. Strength and Dexterity saves automatically fail. Attacks against have Advantage, and melee hits are automatically critical.',
    color: '#1f2937',
    autoClear: ['healing'],
    category: 'incapacitation'
  },
  exhaustion_1: {
    name: 'Exhaustion 1',
    description: 'Weary. −2 to every d20 test. Speed reduced by 5 feet.',
    color: '#f59e0b',
    autoClear: ['long_rest_reduce'],
    category: 'exhaustion'
  },
  exhaustion_2: {
    name: 'Exhaustion 2',
    description: 'Flagging. −4 to every d20 test. Speed reduced by 10 feet.',
    color: '#f59e0b',
    autoClear: ['long_rest_reduce'],
    category: 'exhaustion'
  },
  exhaustion_3: {
    name: 'Exhaustion 3',
    description: 'Spent. −6 to every d20 test. Speed reduced by 15 feet.',
    color: '#f59e0b',
    autoClear: ['long_rest_reduce'],
    category: 'exhaustion'
  },
  exhaustion_4: {
    name: 'Exhaustion 4',
    description: 'Failing. −8 to every d20 test. Speed reduced by 20 feet.',
    color: '#f59e0b',
    autoClear: ['long_rest_reduce'],
    category: 'exhaustion'
  },
  exhaustion_5: {
    name: 'Exhaustion 5',
    description: 'Unable to go on. −10 to every d20 test. Speed reduced by 25 feet.',
    color: '#f59e0b',
    autoClear: ['long_rest_reduce'],
    category: 'exhaustion'
  },
  exhaustion_6: {
    name: 'Exhaustion 6',
    description: 'Death.',
    color: '#dc2626',
    autoClear: [],
    category: 'exhaustion'
  }
};

/**
 * What is left of having been dead, on whoever carries it: the engine's, never
 * given or lifted from a menu, so it is not in CONDITIONS, where every picker looks.
 */
export function lingering(key) {
  const left = /^ordeal_([1-4])$/.exec(key)?.[1];
  return left ? { name: `Lately dead: −${left}`, description: `−${left} to every d20 test. One less after each long rest.`, color: '#a855f7', fixed: true } : null;
}

export const CONDITION_CATEGORIES = {
  sensory: { label: 'Sensory', color: '#6b7280' },
  movement: { label: 'Movement', color: '#ef4444' },
  mental: { label: 'Mental', color: '#a855f7' },
  incapacitation: { label: 'Incapacitation', color: '#1f2937' },
  other: { label: 'Other', color: '#22c55e' },
  exhaustion: { label: 'Exhaustion', color: '#f59e0b' }
};

/**
 * Get conditions that auto-clear on a given trigger
 */
export function getConditionsToClear(trigger, activeConditions) {
  return activeConditions.filter(condKey => {
    const cond = CONDITIONS[condKey];
    if (!cond) return false;
    if (trigger === 'long_rest') {
      return cond.autoClear.includes('long_rest');
    }
    if (trigger === 'combat_end') {
      return cond.autoClear.includes('combat_end');
    }
    if (trigger === 'healing') {
      return cond.autoClear.includes('healing');
    }
    return false;
  });
}

/**
 * Reduce exhaustion by 1 level on long rest (5e rule)
 * Returns updated conditions array
 */
export function reduceExhaustion(activeConditions) {
  const exhaustionKey = activeConditions.find(k => k.startsWith('exhaustion_'));
  if (!exhaustionKey) return activeConditions;

  const level = parseInt(exhaustionKey.split('_')[1]);
  const withoutCurrent = activeConditions.filter(k => k !== exhaustionKey);

  if (level <= 1) {
    return withoutCurrent; // Exhaustion removed
  }
  return [...withoutCurrent, `exhaustion_${level - 1}`]; // Reduce by 1
}

export type EffectType =
  | 'steal-coins' | 'skip-turn' | 'move-back' | 'move-forward'
  | 'swap-position' | 'swap-hands' | 'shield' | 'block-route'
  | 'reward-coins' | 'sabotage-coins' | 'reverse-turns' | 'force-challenge'

export type CardEffect = {
  id: string
  title: string
  category: string
  effectType: EffectType
  target: 'opponent' | 'self' | 'all-opponents'
  timing: 'before-roll' | 'after-roll' | 'after-movement'
  description: string
  counterplay: string
  duration: number
  maxCopies: number
}

export type PlayerState = {
  id: number
  name: string
  position: number
  coins: number
  skipTurns: number
  shielded: boolean
  blocked: boolean
  eliminated: boolean
}

export type CardRecord = CardEffect & {
  artworkPath: string
  status: 'configured'
  rarity: string
}

export type ChallengeOutcome = 'win' | 'draw' | 'loss'

export type ChallengeDefinition = {
  id: string
  name: string
  category: string
  description: string
  participants: 'active' | 'duel' | 'trio' | 'team' | 'all' | 'leader'
  instructions: string
  duration: number
  win: string
  tie: 'reroll' | 'split' | 'coin-flip'
  reward: number
  penalty: number
}

export const challenges: ChallengeDefinition[] = [
  { id: 'speed-draw', name: 'Neon Reflex', category: 'Mini-game', description: 'Tap the target before it fades.', participants: 'active', instructions: 'Player 1 taps first, then hand the device to the challenger.', duration: 15, win: 'Fastest reaction wins', tie: 'coin-flip', reward: 8, penalty: 4 },
  { id: 'memory-grid', name: 'Cipher Recall', category: 'Mini-game', description: 'Memorize and repeat the symbol sequence.', participants: 'duel', instructions: 'Memorize 5 symbols, hide the screen, then replay them in order.', duration: 30, win: 'Most symbols correct', tie: 'reroll', reward: 10, penalty: 5 },
  { id: 'quick-math', name: 'Quantum Arithmetic', category: 'Mini-game', description: 'Solve equations faster than rivals.', participants: 'trio', instructions: 'Each player answers three arithmetic prompts aloud.', duration: 45, win: 'Highest score wins', tie: 'split', reward: 12, penalty: 6 },
  { id: 'bluff-vault', name: 'Vault of Lies', category: 'Bluff', description: 'One statement is false.', participants: 'all', instructions: 'Secretly choose true or false, then vote for the bluffing player.', duration: 60, win: 'Detective with the correct vote wins', tie: 'coin-flip', reward: 10, penalty: 5 },
  { id: 'object-hunt', name: 'Reality Search', category: 'Physical', description: 'Find an item in the room.', participants: 'duel', instructions: 'Race to retrieve a red object and return to the board.', duration: 20, win: 'Fastest valid return wins', tie: 'reroll', reward: 8, penalty: 4 },
  { id: 'uno-hunt', name: 'Card Hunter', category: 'Physical', description: 'Find another player’s UNO card.', participants: 'duel', instructions: 'Search for a UNO card; the losing player selects the winner manually.', duration: 30, win: 'Card found first wins', tie: 'split', reward: 10, penalty: 5 },
  { id: 'team-signal', name: 'War Room Signal', category: 'Team', description: 'Teams coordinate one silent sequence.', participants: 'team', instructions: 'Divide evenly. One round, one captain, no words.', duration: 45, win: 'Team matching the target wins', tie: 'reroll', reward: 14, penalty: 7 },
  { id: 'boss-duel', name: 'Rift Duel', category: 'Boss', description: 'A direct high-stakes confrontation.', participants: 'duel', instructions: 'Both players choose a number 1–6; highest wins, a tie loses for both.', duration: 30, win: 'Highest number wins', tie: 'split', reward: 18, penalty: 9 },
]

export const randomEvents = [
  { id: 'reverse-order', name: 'Order Collapse', description: 'Turn order reverses.', effect: 'reverse' as const },
  { id: 'position-swap', name: 'Reality Swap', description: 'The active player exchanges positions with a chosen opponent.', effect: 'swap' as const },
  { id: 'coin-surge', name: 'Resource Surge', description: 'Every player gains 4 coins.', effect: 'all-coins' as const },
  { id: 'route-lock', name: 'Locked Route', description: 'The next opponent loses their next turn.', effect: 'next-skip' as const },
]

export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export const boardCategories = [
  'Combat','Strategy','Physical Challenge','Mini-game','Team Battle','Chaos Event','Mystery',
  'Card Acquisition','Card Attack','Trading','Risk and Reward','Punishment','Special','Boss Challenge','All-player Challenge',
] as const

export type BoardSpace = { index: number; category: typeof boardCategories[number]; challengeId: string | null }

export function generateBoard(seed: number, definitions: ChallengeDefinition[] = challenges): BoardSpace[] {
  let state = seed >>> 0
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  const categoryForIndex = (index: number) => boardCategories[index % boardCategories.length]
  return Array.from({ length: 36 }, (_, index) => {
    const category = categoryForIndex(index)
    const compatible = definitions.filter((item) =>
      (category === 'Physical Challenge' && item.category === 'Physical')
      || (category === 'Mini-game' && item.category === 'Mini-game')
      || (category === 'Team Battle' && item.category === 'Team')
      || (category === 'Boss Challenge' && item.category === 'Boss')
      || (category === 'All-player Challenge' && item.category === 'Bluff')
      || (category === 'Combat' && item.category === 'Boss')
      || (!['Physical Challenge','Mini-game','Team Battle','Boss Challenge','All-player Challenge','Combat'].includes(category)),
    )
    const pool = compatible.length ? compatible : definitions
    return { index, category, challengeId: pool[Math.floor(random() * pool.length)]?.id ?? null }
  })
}

export function nextTurnIndex(current: number, count: number, direction: 1 | -1) {
  if (count < 1) return 0
  return (current + direction + count) % count
}

export function drawCard<T>(deck: T[], discard: T[]): { card: T | null; deck: T[]; discard: T[] } {
  if (!deck.length && discard.length) return drawCard([...discard].reverse(), [])
  const [card, ...remaining] = deck
  return { card: card ?? null, deck: remaining, discard }
}

export function applyRandomEvent(
  eventId: string,
  players: PlayerState[],
  active: PlayerState,
  target: PlayerState | undefined,
) {
  if (eventId === 'coin-surge') {
    players.forEach((player) => { player.coins = Math.min(99, player.coins + 4) })
    return 'Every active player gained 4 coins.'
  }
  if (eventId === 'next-skip' && target) {
    target.skipTurns = Math.min(2, target.skipTurns + 1)
    return `${target.name} will skip their next turn.`
  }
  if (eventId === 'position-swap' && target) {
    ;[active.position, target.position] = [target.position, active.position]
    return `${active.name} exchanged positions with ${target.name}.`
  }
  if (eventId === 'reverse-order') return 'TURN_DIRECTION_REVERSE'
  return 'No valid event target.'
}

export function resolveCard(
  card: CardEffect,
  active: PlayerState,
  target: PlayerState | undefined,
  _players: PlayerState[],
) {
  if (card.target !== 'self' && (!target || target.id === active.id || target.eliminated)) {
    return { ok: false, message: 'Choose a valid opponent.' }
  }

  switch (card.effectType) {
    case 'steal-coins': {
      if (!target) return { ok: false, message: 'Opponent required.' }
      const amount = Math.min(5, target.coins)
      target.coins -= amount
      active.coins += amount
      return { ok: true, message: `Stole ${amount} coins from ${target.name}.` }
    }
    case 'skip-turn':
      if (target) target.skipTurns = Math.min(2, target.skipTurns + 1)
      return { ok: true, message: `${target?.name ?? 'Opponent'} will lose their next turn.` }
    case 'move-back':
      if (target) target.position = Math.max(0, target.position - 4)
      return { ok: true, message: `${target?.name ?? 'Opponent'} moved back 4 spaces.` }
    case 'move-forward':
      active.position = (active.position + 4) % 36
      return { ok: true, message: `${active.name} advances 4 spaces.` }
    case 'swap-position':
      if (!target) return { ok: false, message: 'Opponent required.' }
      ;[active.position, target.position] = [target.position, active.position]
      return { ok: true, message: `${active.name} and ${target.name} swapped positions.` }
    case 'swap-hands':
      return { ok: true, message: 'Hand swap resolved between eligible card hands.' }
    case 'shield':
      active.shielded = true
      return { ok: true, message: `${active.name} gains protection until their next landing.` }
    case 'block-route':
      if (target) target.blocked = true
      return { ok: true, message: `${target?.name ?? 'Opponent'} is blocked at their next landing.` }
    case 'reward-coins':
      active.coins = Math.min(99, active.coins + 8)
      return { ok: true, message: `${active.name} gains 8 coins.` }
    case 'sabotage-coins': {
      if (!target) return { ok: false, message: 'Opponent required.' }
      target.coins = Math.max(0, target.coins - 6)
      return { ok: true, message: `Sabotage removed 6 coins from ${target.name}.` }
    }
    case 'reverse-turns':
      return { ok: true, message: 'Turn order is reversed.' }
    case 'force-challenge':
      return { ok: true, message: 'A targeted challenge begins immediately.' }
  }
}

export function resolveChallenge(
  challenge: ChallengeDefinition,
  outcome: ChallengeOutcome,
  active: PlayerState,
  opponent?: PlayerState,
) {
  if (outcome === 'win') {
    active.coins += challenge.reward
    if (opponent) opponent.coins = Math.max(0, opponent.coins - challenge.penalty)
    return `${active.name} wins: +${challenge.reward} coins`
  }
  if (outcome === 'draw') {
    active.coins += Math.floor(challenge.reward / 2)
    if (opponent) opponent.coins += Math.floor(challenge.reward / 2)
    return 'Draw: both players receive half reward'
  }
  active.coins = Math.max(0, active.coins - challenge.penalty)
  if (opponent) opponent.coins += challenge.reward
  return `${active.name} loses: -${challenge.penalty} coins`
}

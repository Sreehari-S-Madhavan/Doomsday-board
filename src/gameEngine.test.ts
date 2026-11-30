import { describe, expect, it } from 'vitest'
import {
  applyRandomEvent,
  drawCard,
  generateBoard,
  nextTurnIndex,
  resolveCard,
  resolveChallenge,
  shuffle,
  type CardEffect,
  type PlayerState,
} from './gameEngine'

const player = (id: number, overrides: Partial<PlayerState> = {}): PlayerState => ({
  id,
  name: `Player ${id}`,
  position: 0,
  coins: 20,
  skipTurns: 0,
  shielded: false,
  blocked: false,
  eliminated: false,
  ...overrides,
})

const card = (effectType: CardEffect['effectType'], target: CardEffect['target'] = 'opponent'): CardEffect => ({
  id: 'test-card',
  title: 'Test Card',
  category: 'Test',
  effectType,
  target,
  timing: 'before-roll',
  description: 'Test effect',
  counterplay: 'None',
  duration: 1,
  maxCopies: 1,
})

describe('game engine', () => {
  it('generates a stable 36-space board for the same seed', () => {
    expect(generateBoard(42)).toEqual(generateBoard(42))
    expect(generateBoard(42)).toHaveLength(36)
  })

  it('rejects active-player and eliminated targets', () => {
    const active = player(1)
    expect(resolveCard(card('steal-coins'), active, active, [active]).ok).toBe(false)

    const eliminated = player(2, { eliminated: true })
    expect(resolveCard(card('steal-coins'), active, eliminated, [active, eliminated]).ok).toBe(false)
  })

  it('transfers coins safely and never makes a resource negative', () => {
    const active = player(1)
    const target = player(2, { coins: 3 })
    expect(resolveCard(card('steal-coins'), active, target, [active, target]).ok).toBe(true)
    expect(target.coins).toBe(0)
    expect(active.coins).toBe(23)

    target.coins = 0
    active.coins = 0
    expect(resolveCard(card('sabotage-coins'), active, target, [active, target]).ok).toBe(true)
    expect(target.coins).toBe(0)
  })

  it('supports movement, shielding, swapping and skipping', () => {
    const active = player(1)
    const target = player(2, { position: 10 })

    resolveCard(card('move-back'), active, target, [active, target])
    expect(target.position).toBe(6)
    resolveCard(card('swap-position'), active, target, [active, target])
    expect(active.position).toBe(6)
    expect(target.position).toBe(0)
    resolveCard(card('shield', 'self'), active, undefined, [active])
    expect(active.shielded).toBe(true)
    resolveCard(card('skip-turn'), active, target, [active, target])
    expect(target.skipTurns).toBe(1)
  })

  it('rotates turns in both directions', () => {
    expect(nextTurnIndex(0, 4, 1)).toBe(1)
    expect(nextTurnIndex(0, 4, -1)).toBe(3)
    expect(nextTurnIndex(3, 4, 1)).toBe(0)
  })

  it('draws cards and recycles discard pile', () => {
    const first = drawCard(['a', 'b'], [])
    expect(first.card).toBe('a')
    expect(first.deck).toEqual(['b'])
    const recycled = drawCard([], ['c', 'd'])
    expect(recycled.card).toBe('d')
  })

  it('shuffles without mutating the input', () => {
    const input = [1, 2, 3, 4]
    let seed = 10
    const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647)
    const result = shuffle(input, random)
    expect(input).toEqual([1, 2, 3, 4])
    expect(result).toHaveLength(4)
  })

  it('resolves challenge rewards, losses and draws', () => {
    const challenge = {
      id: 'test', name: 'Test', category: 'Mini-game', description: '',
      participants: 'duel' as const, instructions: '', duration: 30,
      win: 'winner', tie: 'split' as const, reward: 10, penalty: 5,
    }
    const active = player(1)
    const opponent = player(2)
    resolveChallenge(challenge, 'win', active, opponent)
    expect(active.coins).toBe(30)
    expect(opponent.coins).toBe(15)

    resolveChallenge(challenge, 'draw', active, opponent)
    expect(active.coins).toBe(35)
    resolveChallenge(challenge, 'loss', active, opponent)
    expect(active.coins).toBe(30)
  })

  it('applies random events safely', () => {
    const active = player(1)
    const target = player(2)
    expect(applyRandomEvent('coin-surge', [active, target], active, target)).toContain('4 coins')
    expect(applyRandomEvent('next-skip', [active, target], active, target)).toContain('skip')
    expect(target.skipTurns).toBe(1)
  })
})

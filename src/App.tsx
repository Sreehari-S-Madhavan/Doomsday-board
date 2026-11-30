import { useEffect, useMemo, useState } from 'react'
import { audioManager } from './audioManager'
import { challenges, drawCard, generateBoard, nextTurnIndex, resolveCard, resolveChallenge, shuffle as shuffleCards, type CardEffect, type ChallengeOutcome } from './gameEngine'
import './App.css'

type CardRecord = {
  id: string
  displayName: string
  artworkPath: string
  category: string
  rarity: string
  description: string
  effectType: string | null
  targetRequirement: string | null
  activationRequirement: string | null
  restrictions: string[]
  duration: string | null
  counterplay: string | null
  resolutionLogic: string | null
  expiration: string
  maxCopies: number
  status: 'configured' | 'unconfigured' | 'excluded'
}

type Player = { id: number; name: string; position: number; coins: number; color: string; skipTurns: number; shielded: boolean; blocked: boolean; eliminated: boolean }
type Screen = 'home' | 'lobby' | 'game' | 'cards' | 'rulebook' | 'settings'

const playerColors = ['#ff4d8d', '#33d6a6', '#ffb347', '#7d9cff', '#b77cff', '#54c9ff']

function targetRequirementForCard(card: CardRecord): CardEffect['target'] {
  if (card.effectType === 'move-forward' || card.effectType === 'reward-coins' || card.effectType === 'shield') return 'self'
  if (card.effectType === 'reverse-turns') return 'all-opponents'
  return 'opponent'
}

function seededRandom(seed: number) {
  let value = seed >>> 0
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
}

export function buildDeck(cards: CardRecord[], quantities: Record<string, number> = {}) {
  const deck: CardRecord[] = []
  for (const card of cards) {
    if (card.status !== 'configured') continue
    const copies = Math.min(quantities[card.id] ?? 1, card.maxCopies)
    for (let copy = 0; copy < copies; copy++) deck.push(card)
  }
  return deck
}

function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const [cards, setCards] = useState<CardRecord[]>([])
  const [selectedCard, setSelectedCard] = useState<CardRecord | null>(null)
  const [targetId, setTargetId] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('name')
  const [players, setPlayers] = useState<Player[]>([
    { id: 1, name: 'Player 1', position: 0, coins: 20, color: playerColors[0], skipTurns: 0, shielded: false, blocked: false, eliminated: false },
    { id: 2, name: 'Player 2', position: 0, coins: 20, color: playerColors[1], skipTurns: 0, shielded: false, blocked: false, eliminated: false },
  ])
  const [turn, setTurn] = useState(0)
  const [log, setLog] = useState('Start the chaos!')
  const [dice, setDice] = useState<number | null>(null)
  const [hand, setHand] = useState<CardRecord[]>([])
  const [discard, setDiscard] = useState<CardRecord[]>([])
  const [notice, setNotice] = useState('')
  const [challenge, setChallenge] = useState<(typeof challenges)[number] | null>(null)
  const [turnDirection, setTurnDirection] = useState<1 | -1>(1)
  const [audioPrefs, setAudioPrefs] = useState(audioManager.getPreferences())
  const [currentTrack, setCurrentTrack] = useState<string | null>(null)
  const [deck, setDeck] = useState<CardRecord[]>([])
  const [board, setBoard] = useState(() => generateBoard(Date.now()))
  const [miniGameStarted, setMiniGameStarted] = useState(false)
  const [miniGameTargetVisible, setMiniGameTargetVisible] = useState(false)
  const [miniGameStartedAt, setMiniGameStartedAt] = useState(0)
  const [miniGameScore, setMiniGameScore] = useState<number | null>(null)

  useEffect(() => {
    audioManager.initialize()
    void audioManager.loadManifest().then(() => {
      audioManager.setMusicContext('menu')
      setCurrentTrack(audioManager.getCurrentTrackName() ?? null)
    })
  }, [])

  useEffect(() => {
    if (screen === 'lobby') audioManager.setMusicContext('lobby')
    else if (screen === 'game') audioManager.setMusicContext('gameplay')
    else if (screen === 'cards' || screen === 'rulebook' || screen === 'settings') audioManager.setMusicContext('menu')
    setCurrentTrack(audioManager.getCurrentTrackName() ?? null)
  }, [screen])

  useEffect(() => {
    fetch('/card-manifest.json')
      .then((response) => response.json())
      .then((manifest: { cards: CardRecord[] }) => setCards(manifest.cards ?? []))
      .catch(() => setCards([]))
  }, [])

  useEffect(() => {
    const saved = localStorage.getItem('ultimate-chaos-save')
    if (!saved) return
    try {
      const state = JSON.parse(saved) as {
        players: typeof players
        turn: number
        turnDirection: 1 | -1
        deck: CardRecord[]
        hand: CardRecord[]
        discard: CardRecord[]
        board: typeof board
      }
      setPlayers(state.players)
      setTurn(state.turn)
      setTurnDirection(state.turnDirection)
      setDeck(state.deck)
      setHand(state.hand)
      setDiscard(state.discard)
      setBoard(state.board)
    } catch {
      localStorage.removeItem('ultimate-chaos-save')
    }
  }, [])

  useEffect(() => {
    if (screen !== 'game') return
    localStorage.setItem('ultimate-chaos-save', JSON.stringify({
      players, turn, turnDirection, deck, hand, discard, board,
    }))
  }, [screen, players, turn, turnDirection, deck, hand, discard, board])

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(cards.map((card) => card.category))).sort()],
    [cards],
  )

  const visibleCards = useMemo(() => {
    const term = search.trim().toLowerCase()
    return cards
      .filter((card) =>
        (category === 'All' || card.category === category)
        && (!term || `${card.displayName} ${card.description}`.toLowerCase().includes(term)),
      )
      .sort((left, right) => {
        if (sort === 'status') return left.status.localeCompare(right.status)
        if (sort === 'category') return left.category.localeCompare(right.category)
        return left.displayName.localeCompare(right.displayName)
      })
  }, [cards, category, search, sort])

  const addPlayer = () => {
    if (players.length >= 6) return
    setPlayers((current) => [
      ...current,
      { id: current.length + 1, name: `Player ${current.length + 1}`, position: 0, coins: 20, color: playerColors[current.length], skipTurns: 0, shielded: false, blocked: false, eliminated: false },
    ])
  }

  const updatePlayerName = (id: number, name: string) => {
    setPlayers((current) => current.map((player) => player.id === id ? { ...player, name } : player))
  }

  const startGame = () => {
    const seed = Date.now()
    const shuffledDeck = shuffleCards(buildDeck(cards), seededRandom(seed))
    setDeck(shuffledDeck)
    setHand([])
    setDiscard([])
    setTurn(0)
    setTurnDirection(1)
    setBoard(generateBoard(seed))
    setDice(null)
    audioManager.initialize()
    audioManager.setMusicContext('gameplay')
    setCurrentTrack(audioManager.getCurrentTrackName() ?? null)
    setLog(`${players[0].name} begins!`)
    setScreen('game')
  }

  const rollDice = () => {
    if (dice !== null) {
      setNotice('Move resolved. End the turn before rolling again.')
      return
    }
    const roll = 1 + Math.floor(Math.random() * 6)
    setDice(roll)
    setPlayers((current) => current.map((player, index) =>
      index === turn ? { ...player, position: (player.position + roll) % 36, coins: player.coins + 2 } : player,
    ))
    audioManager.playSfx('dice')
    setLog(`${players[turn].name} rolls ${roll} and moves ${roll} spaces.`)
    if (roll >= 5) {
      const assigned = challenges[(turn + roll) % challenges.length]
      setChallenge(assigned)
      audioManager.playMusicEvent('mystery')
    }
  }

  const endTurn = () => {
    setTurn((current) => nextTurnIndex(current, players.length, turnDirection))
    setDice(null)
    setChallenge(null)
    const seed = Date.now()
    setBoard(generateBoard(seed))
    const drawn = drawCard(deck, discard)
    if (drawn.card) setHand((current) => [...current, drawn.card as CardRecord])
    setDeck(drawn.deck)
    setDiscard(drawn.discard)
    audioManager.setMusicContext('gameplay')
    setCurrentTrack(audioManager.getCurrentTrackName() ?? null)
    setLog(`${players[(turn + turnDirection + players.length) % players.length].name}'s turn`)
  }

  const activateCard = () => {
    if (!selectedCard) return
    if (selectedCard.status !== 'configured') {
      setNotice('This card is not playable until a gameplay effect is configured.')
      return
    }
    if (!selectedCard.effectType) {
      setNotice('The card engine rejected an undefined effect.')
      return
    }
    const active = players[turn]
    const target = targetId ? players.find((player) => player.id === targetId) : undefined
    const result = resolveCard({
      id: selectedCard.id,
      title: selectedCard.displayName,
      category: selectedCard.category,
      effectType: selectedCard.effectType as CardEffect['effectType'],
      target: targetRequirementForCard(selectedCard),
      timing: 'before-roll',
      description: selectedCard.description,
      counterplay: selectedCard.counterplay ?? 'None',
      duration: selectedCard.duration ? 1 : 0,
      maxCopies: selectedCard.maxCopies,
    }, active, target, players)
    if (!result.ok) {
      setNotice(result.message)
      return
    }
    if (selectedCard.effectType === 'reverse-turns') setTurnDirection((direction) => direction === 1 ? -1 : 1)
    setPlayers((current) => current.map((player) => {
      const updated = players.find((item) => item.id === player.id)
      return updated ? { ...player, coins: updated.coins, position: updated.position } : player
    }))
    setDiscard((current) => [...current, selectedCard])
    setHand((current) => current.filter((card) => card.id !== selectedCard.id))
    audioManager.playSfx('card')
    setNotice(result.message)
    setSelectedCard(null)
    setTargetId(null)
  }

  const resolveActiveChallenge = (outcome: ChallengeOutcome) => {
    if (!challenge) return
    const opponent = players.find((player) => player.id !== players[turn]?.id)
    const result = resolveChallenge(challenge, outcome, players[turn], opponent)
    setPlayers((current) => current.map((player) => ({
      ...player,
      coins: players.find((item) => item.id === player.id)?.coins ?? player.coins,
    })))
    setNotice(result)
    setChallenge(null)
    audioManager.playSfx(outcome === 'win' ? 'victory' : 'defeat')
  }

  const startReactionMiniGame = () => {
    setMiniGameStarted(true)
    setMiniGameScore(null)
    setMiniGameTargetVisible(false)
    window.setTimeout(() => {
      setMiniGameTargetVisible(true)
      setMiniGameStartedAt(performance.now())
    }, 900 + Math.floor(Math.random() * 1600))
  }

  const hitReactionTarget = () => {
    if (!miniGameTargetVisible) return
    const milliseconds = Math.round(performance.now() - miniGameStartedAt)
    setMiniGameScore(milliseconds)
    setMiniGameTargetVisible(false)
  }

  const nav = [
    ['home', 'Home'],
    ['lobby', 'Lobby'],
    ['game', 'Game'],
    ['cards', 'Cards'],
    ['rulebook', 'Rules'],
    ['settings', 'Settings'],
  ] as const

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setScreen('home')} aria-label="Ultimate Chaos home">
          <span className="brand-bolt">UC</span>
          <span>ULTIMATE CHAOS</span>
        </button>
        <nav className="desktop-nav" aria-label="Primary navigation">
          {nav.map(([key, label]) => (
            <button className={screen === key ? 'active' : ''} key={key} onClick={() => setScreen(key)}>{label}</button>
          ))}
        </nav>
      </header>

      {screen === 'home' && (
        <section className="hero-screen">
          <div className="hero-copy">
            <p className="eyebrow">PARTY BOARD GAME</p>
            <h1>WELCOME TO<br /><em>ULTIMATE CHAOS</em></h1>
            <p className="hero-text">Dice, cards, challenges and betrayal collide. Outsmart your friends and survive the board.</p>
            <div className="hero-actions">
              <button className="primary" onClick={() => setScreen('lobby')}>Create game</button>
              <button className="secondary" onClick={() => setScreen('rulebook')}>How to play</button>
            </div>
          </div>
          <div className="hero-art">
            {cards.slice(0, 3).map((card, index) => (
              <img key={card.id} src={card.artworkPath} alt="" className={`floating-card card-${index + 1}`} />
            ))}
          </div>
        </section>
      )}

      {screen === 'lobby' && (
        <section className="content-screen">
          <div className="section-heading">
            <div><p className="eyebrow">GAME SETUP</p><h1>Player lobby</h1></div>
            <span className="count-badge">{players.length}/6 players</span>
          </div>
          <div className="lobby-grid">
            <section className="panel player-panel">
              {players.map((player) => (
                <div className="player-row" key={player.id}>
                  <span className="player-avatar" style={{ background: player.color }}>{player.name.charAt(0).toUpperCase() || '?'}</span>
                  <input value={player.name} onChange={(event) => updatePlayerName(player.id, event.target.value)} aria-label={`Player ${player.id} name`} />
                  <button onClick={() => setPlayers((current) => current.filter((item) => item.id !== player.id))} disabled={players.length <= 2} aria-label={`Remove ${player.name}`}>×</button>
                </div>
              ))}
              <button className="add-player" onClick={addPlayer} disabled={players.length >= 6}>+ Add player</button>
            </section>
            <section className="panel setup-panel">
              <h2>Card setup</h2>
              <p><strong>{cards.length}</strong> discovered cards</p>
              <p><strong>{cards.filter((card) => card.status === 'configured').length}</strong> configured and playable</p>
              <p className="warning">Unconfigured artwork is safely excluded from the deck.</p>
              <button className="secondary full" onClick={() => setScreen('cards')}>Review card collection</button>
            </section>
          </div>
          <button className="primary start-button" onClick={startGame}>Start chaos</button>
        </section>
      )}

      {screen === 'game' && (
        <section className="game-screen">
          <aside className="game-sidebar">
            <p className="eyebrow">TURN {turn + 1}</p>
            <h2>{players[turn].name}</h2>
            {players.map((player, index) => (
              <div className={`game-player ${index === turn ? 'turn' : ''}`} key={player.id}>
                <span className="dot" style={{ background: player.color }} />
                <strong>{player.name}</strong>
                <span>{player.coins} coins</span>
              </div>
            ))}
          </aside>
          <div className="board-wrap">
            <div className="board" aria-label="36-space game board">
              {Array.from({ length: 36 }, (_, index) => {
                const occupants = players.filter((player) => player.position === index)
                return (
                  <div className={`space space-${(index % 4) + 1}`} key={index}>
                    <span>{index + 1}</span>
                    {occupants.map((player) => <i key={player.id} style={{ background: player.color }} title={player.name} />)}
                  </div>
                )
              })}
            </div>
          </div>
          <aside className="action-panel">
            <p className="eyebrow">LIVE STATUS</p>
            <div className="dice-display">{dice ?? '?'}</div>
            <p className="game-log">{log}</p>
            <p className="deck-status">{hand.length} in hand · {discard.length} discarded</p>
            <button className="primary full" onClick={rollDice} disabled={dice !== null}>Roll dice</button>
            <button className="secondary full" onClick={endTurn}>End turn</button>
            <button className="secondary full" onClick={() => setScreen('cards')} disabled={cards.filter((card) => card.status === 'configured').length === 0}>
              Use card
            </button>
            {challenge && (
              <div className="challenge-overlay" role="dialog" aria-label={challenge.name}>
                <p className="eyebrow">{challenge.category}</p>
                <h2>{challenge.name}</h2>
                <p>{challenge.instructions}</p>
                <p><strong>{challenge.duration}s</strong> · Win: {challenge.win}</p>
                <div className="challenge-actions">
                  <button className="primary" onClick={() => resolveActiveChallenge('win')}>Winner</button>
                  <button className="secondary" onClick={() => resolveActiveChallenge('draw')}>Draw</button>
                  <button className="secondary" onClick={() => resolveActiveChallenge('loss')}>Loss</button>
                </div>
                {challenge.category === 'Mini-game' && (
                  <div className="reaction-game">
                    <button className="secondary full" onClick={startReactionMiniGame} disabled={miniGameStarted && miniGameScore === null}>Start reaction game</button>
                    {miniGameStarted && miniGameScore === null && (
                      <button className={`reaction-target ${miniGameTargetVisible ? 'visible' : ''}`} onClick={hitReactionTarget} disabled={!miniGameTargetVisible}>Tap</button>
                    )}
                    {miniGameScore !== null && <p>Reaction time: {miniGameScore} ms</p>}
                  </div>
                )}
              </div>
            )}
          </aside>
        </section>
      )}

      {screen === 'cards' && (
        <section className="content-screen cards-screen">
          <div className="section-heading">
            <div><p className="eyebrow">DYNAMIC COLLECTION</p><h1>Card library</h1></div>
            <span className="count-badge">{cards.length} assets</span>
          </div>
          <div className="card-toolbar">
            <input type="search" placeholder="Search cards..." value={search} onChange={(event) => setSearch(event.target.value)} />
            <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Card category">
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
            <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort cards">
              <option value="name">Name</option>
              <option value="category">Category</option>
              <option value="status">Status</option>
            </select>
          </div>
          <div className="card-layout">
            <div className="card-grid">
              {visibleCards.map((card) => (
                <button
                  className={`card-tile ${selectedCard?.id === card.id ? 'selected' : ''}`}
                  key={card.id}
                  onClick={() => { setSelectedCard(card); setNotice('') }}
                >
                  <img src={card.artworkPath} alt={card.displayName} />
                  <span className="card-title">{card.displayName}</span>
                  <span className={`availability ${card.status}`}>{card.status === 'configured' ? 'Available' : 'Not configured'}</span>
                </button>
              ))}
            </div>
            {selectedCard && (
              <aside className="card-preview">
                <img src={selectedCard.artworkPath} alt={selectedCard.displayName} />
                <div className="preview-details">
                  <p className="eyebrow">{selectedCard.category}</p>
                  <h2>{selectedCard.displayName}</h2>
                  <p>{selectedCard.description}</p>
                  {selectedCard.status !== 'configured' && <p className="warning">Effect configuration required before activation.</p>}
                  {selectedCard.status === 'configured' && (
                    <select value={targetId ?? ''} onChange={(event) => setTargetId(event.target.value ? Number(event.target.value) : null)}>
                      <option value="">Choose target</option>
                      {players.filter((player) => player.id !== players[turn]?.id).map((player) => <option value={player.id} key={player.id}>{player.name}</option>)}
                    </select>
                  )}
                  <div className="preview-actions">
                    <button className="primary" onClick={activateCard} disabled={selectedCard.status !== 'configured'}>Activate</button>
                    <button className="secondary" onClick={() => { setSelectedCard(null); setTargetId(null) }}>Cancel</button>
                  </div>
                  {notice && <p className="notice">{notice}</p>}
                </div>
              </aside>
            )}
          </div>
        </section>
      )}

      {screen === 'rulebook' && (
        <section className="content-screen rulebook">
          <p className="eyebrow">HOW TO PLAY</p>
          <h1>Rulebook</h1>
          <div className="rule-grid">
            <article><span>01</span><h2>Roll</h2><p>Move around the board and collect coins.</p></article>
            <article><span>02</span><h2>Draw</h2><p>Use only cards with approved gameplay configuration.</p></article>
            <article><span>03</span><h2>Resolve</h2><p>Targets, restrictions and durations are checked before effects execute.</p></article>
            <article><span>04</span><h2>Chaos</h2><p>The last player standing—or richest—wins.</p></article>
          </div>
        </section>
      )}

      {screen === 'settings' && (
        <section className="content-screen settings">
          <p className="eyebrow">PREFERENCES</p>
          <h1>Settings</h1>
          <div className="panel">
            <label>
              <span>Background music</span>
              <input type="checkbox" checked={audioPrefs.bgmEnabled && !audioPrefs.bgmMuted} onChange={(event) => {
                const next = { bgmEnabled: event.target.checked, bgmMuted: !event.target.checked }
                audioManager.setPreferences(next)
                setAudioPrefs(audioManager.getPreferences())
              }} />
            </label>
            <label>
              <span>Music volume</span>
              <input type="range" min="0" max="1" step="0.05" value={audioPrefs.bgmVolume} onChange={(event) => {
                audioManager.setPreferences({ bgmVolume: Number(event.target.value) })
                setAudioPrefs(audioManager.getPreferences())
              }} />
            </label>
            <label>
              <span>Sound effects</span>
              <input type="checkbox" checked={audioPrefs.sfxEnabled && !audioPrefs.sfxMuted} onChange={(event) => {
                const next = { sfxEnabled: event.target.checked, sfxMuted: !event.target.checked }
                audioManager.setPreferences(next)
                setAudioPrefs(audioManager.getPreferences())
              }} />
            </label>
            <label>
              <span>SFX volume</span>
              <input type="range" min="0" max="1" step="0.05" value={audioPrefs.sfxVolume} onChange={(event) => {
                audioManager.setPreferences({ sfxVolume: Number(event.target.value) })
                setAudioPrefs(audioManager.getPreferences())
              }} />
            </label>
            <label>
              <span>Shuffle playlist</span>
              <input type="checkbox" checked={audioPrefs.shuffle} onChange={(event) => {
                audioManager.setPreferences({ shuffle: event.target.checked })
                setAudioPrefs(audioManager.getPreferences())
              }} />
            </label>
            <label>
              <span>Current track</span>
              <strong>{currentTrack ?? 'Menu playlist ready'}</strong>
            </label>
            <button className="secondary full" onClick={() => { audioManager.skipTrack(); setCurrentTrack(audioManager.getCurrentTrackName() ?? null) }}>Skip track</button>
            <button className="secondary full" onClick={() => audioManager.playSfx('notification')}>Test SFX</button>
          </div>
        </section>
      )}

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {nav.slice(0, 5).map(([key, label]) => (
          <button className={screen === key ? 'active' : ''} key={key} onClick={() => setScreen(key)}>
            {label}
          </button>
        ))}
      </nav>
    </main>
  )
}

export default App

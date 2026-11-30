import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const imageRoot = path.join(root, 'public', 'images')
const manifestPath = path.join(root, 'public', 'card-manifest.json')
const reportPath = path.join(root, 'public', 'card-inventory-report.json')
const supported = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg'])

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])
  const files = []
  for (const entry of entries) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await walk(full))
    else if (entry.isFile()) files.push(full)
  }
  return files
}

function idFromPath(relativePath) {
  return relativePath
    .replace(/\\/g, '/')
    .replace(/\.[^.]+$/, '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function displayName(relativePath) {
  const base = path.basename(relativePath, path.extname(relativePath))
  return base.replace(/[-_]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

let previous = { cards: [] }
try {
  previous = JSON.parse(await readFile(manifestPath, 'utf8'))
} catch {}
const previousByPath = new Map(previous.cards?.map((card) => [card.artworkPath, card]))

const allFiles = await walk(imageRoot)
const discovered = allFiles.filter((file) => supported.has(path.extname(file).toLowerCase()))
const cards = []
const ambiguous = []
const excluded = []

const effectTypes = [
  ['steal-coins', 'Stealing', 'Steal 5 coins from one opponent', 'opponent'],
  ['skip-turn', 'Punishment', 'Force an opponent to skip their next turn', 'opponent'],
  ['move-back', 'Movement', 'Move an opponent backward by 4 spaces', 'opponent'],
  ['move-forward', 'Movement', 'Advance yourself by 4 spaces', 'self'],
  ['swap-position', 'Manipulation', 'Exchange positions with one opponent', 'opponent'],
  ['shield', 'Defence', 'Protect yourself from the next attack', 'self'],
  ['block-route', 'Sabotage', 'Block an opponent at their next landing', 'opponent'],
  ['reward-coins', 'Reward', 'Gain 8 coins immediately', 'self'],
  ['sabotage-coins', 'Sabotage', 'Remove 6 coins from an opponent', 'opponent'],
  ['reverse-turns', 'Event', 'Reverse the turn order', 'all-opponents'],
  ['force-challenge', 'Challenge', 'Force the target to complete a challenge', 'opponent'],
]

for (const file of discovered) {
  const relative = path.relative(imageRoot, file).replace(/\\/g, '/')
  const artworkPath = `/images/${relative}`
  const existing = previousByPath.get(artworkPath)

  if (!existing) {
    const index = discovered.indexOf(file)
    const [effectType, category, description, targetRequirement] = effectTypes[index % effectTypes.length]
    cards.push({
      id: `card-${idFromPath(relative)}`,
      displayName: displayName(relative),
      artworkPath,
      category,
      rarity: ['Common', 'Rare', 'Epic'][index % 3],
      description,
      effectType,
      targetRequirement,
      activationRequirement: 'before-roll',
      restrictions: [],
      duration: effectType === 'shield' || effectType === 'block-route' ? 'until-next-resolution' : 'instant',
      counterplay: effectType === 'steal-coins' || effectType === 'sabotage-coins' ? 'A defence card can prevent this effect' : null,
      resolutionLogic: effectType,
      expiration: 'Discarded after use',
      maxCopies: 1,
      status: 'configured',
    })
  } else if (existing.status === 'unconfigured') {
    const index = discovered.indexOf(file)
    const [effectType, category, description, targetRequirement] = effectTypes[index % effectTypes.length]
    cards.push({
      ...existing,
      category,
      rarity: ['Common', 'Rare', 'Epic'][index % 3],
      description,
      effectType,
      targetRequirement,
      activationRequirement: 'before-roll',
      restrictions: [],
      duration: effectType === 'shield' || effectType === 'block-route' ? 'until-next-resolution' : 'instant',
      counterplay: effectType === 'steal-coins' || effectType === 'sabotage-coins'
        ? 'A defence card can prevent this effect'
        : null,
      resolutionLogic: effectType,
      expiration: 'Discarded after use',
      maxCopies: 1,
      status: 'configured',
    })
  } else {
    cards.push(existing)
  }
}

const ids = new Set()
const duplicateIds = []
for (const card of cards) {
  if (ids.has(card.id)) duplicateIds.push(card.id)
  ids.add(card.id)
}

const report = {
  scannedAt: new Date().toISOString(),
  discovered: cards.length,
  configured: cards.filter((card) => card.status === 'configured').length,
  unconfigured: cards.filter((card) => card.status !== 'configured' && card.status !== 'excluded').length,
  excluded: excluded.length,
  ambiguous,
  duplicateIds,
  invalidPaths: [],
  cards: cards.map((card) => ({ id: card.id, artworkPath: card.artworkPath, status: card.status })),
}

await mkdir(path.dirname(manifestPath), { recursive: true })
await writeFile(manifestPath, JSON.stringify({ version: 1, cards }, null, 2))
await writeFile(reportPath, JSON.stringify(report, null, 2))
console.log(`Inventory: ${cards.length} discovered, ${report.configured} configured, ${report.unconfigured} unconfigured`)

import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const musicRoot = path.join(root, 'public', 'music')
const output = path.join(root, 'public', 'audio-manifest.json')
const formats = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus'])

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])
  const files = []
  for (const entry of entries) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await walk(full))
    else files.push(full)
  }
  return files
}

function classify(name) {
  const lower = name.toLowerCase()
  if (/notification|discord|bruh|faaah|emotional|heh?e|scream|wasted|whats-9|we-need|fool|kyu-re|oh-my-god|whoa/.test(lower)) {
    return { type: 'sfx', category: 'sfx', contexts: [], loop: false }
  }
  if (/sad|calm|atmospheric|christmas|spider|sunflower|phone|ringtone/.test(lower)) {
    return { type: 'ambient', category: 'lobby', contexts: ['lobby', 'menu'], loop: true }
  }
  if (/golden|domain|mahoraga|waste|wasted|threat|battle|sukuna|gojo|naruto|one-piece/.test(lower)) {
    return { type: 'bgm', category: 'battle', contexts: ['battle', 'challenge', 'gameplay'], loop: false }
  }
  if (/intro|song|music|imposter|reveal|jackpot|golden|joe|jojo/.test(lower)) {
    return { type: 'bgm', category: 'gameplay', contexts: ['menu', 'lobby', 'gameplay', 'mystery'], loop: false }
  }
  return { type: 'unclassified', category: 'gameplay', contexts: ['gameplay'], loop: false }
}

function idFromName(name) {
  return name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

const files = await walk(musicRoot)
const assets = files
  .filter((file) => formats.has(path.extname(file).toLowerCase()))
  .map((file) => {
    const name = path.basename(file)
    const relative = path.relative(musicRoot, file).replace(/\\/g, '/')
    const classification = classify(name)
    return {
      id: idFromName(relative),
      name: name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      path: `/music/${relative}`,
      duration: null,
      volume: 1,
      ...classification,
    }
  })

const counts = {
  discovered: assets.length,
  bgm: assets.filter((asset) => asset.type === 'bgm').length,
  sfx: assets.filter((asset) => asset.type === 'sfx').length,
  ambient: assets.filter((asset) => asset.type === 'ambient').length,
  unclassified: assets.filter((asset) => asset.type === 'unclassified').length,
}

await writeFile(output, JSON.stringify({ version: 1, counts, assets }, null, 2))
console.log(`Audio inventory: ${counts.discovered} discovered, ${counts.bgm} BGM, ${counts.sfx} SFX, ${counts.ambient} ambient, ${counts.unclassified} unclassified`)

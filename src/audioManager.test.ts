import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'

describe('audio and card manifests', () => {
  it('contains valid card paths and unique IDs', async () => {
    const manifest = JSON.parse(await readFile('public/card-manifest.json', 'utf8'))
    const ids = manifest.cards.map((card: { id: string }) => card.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(manifest.cards.length).toBeGreaterThan(0)
    expect(manifest.cards.every((card: { artworkPath: string }) => card.artworkPath.startsWith('/images/'))).toBe(true)
  })

  it('contains an offline audio manifest with no remote URLs', async () => {
    const manifest = JSON.parse(await readFile('public/audio-manifest.json', 'utf8'))
    expect(manifest.assets.length).toBeGreaterThan(0)
    expect(manifest.assets.every((asset: { path: string }) => asset.path.startsWith('/music/'))).toBe(true)
  })
})

export type AudioCategory = 'menu' | 'lobby' | 'gameplay' | 'battle' | 'mystery' | 'victory' | 'defeat' | 'sfx'
export type AudioContext = 'menu' | 'lobby' | 'gameplay' | 'battle' | 'mystery' | 'challenge' | 'victory' | 'defeat'

export type AudioAsset = {
  id: string
  name: string
  path: string
  type: 'bgm' | 'sfx' | 'ambient' | 'unclassified'
  category: AudioCategory
  duration: number
  loop: boolean
  volume: number
  contexts: AudioContext[]
}

export type AudioPreferences = {
  bgmEnabled: boolean
  sfxEnabled: boolean
  bgmMuted: boolean
  sfxMuted: boolean
  bgmVolume: number
  sfxVolume: number
  shuffle: boolean
}

const defaultPreferences: AudioPreferences = {
  bgmEnabled: true,
  sfxEnabled: true,
  bgmMuted: false,
  sfxMuted: false,
  bgmVolume: 0.55,
  sfxVolume: 0.8,
  shuffle: true,
}

class AudioManager {
  private bgm: HTMLAudioElement | null = null
  private sfx: HTMLAudioElement | null = null
  private assets: AudioAsset[] = []
  private preferences: AudioPreferences = defaultPreferences
  private history: string[] = []
  private context: AudioContext = 'menu'
  private initialized = false
  private appHidden = false

  constructor() {
    const saved = localStorage.getItem('ultimate-chaos-audio')
    if (saved) {
      try { this.preferences = { ...defaultPreferences, ...JSON.parse(saved) } } catch {}
    }
  }

  async loadManifest() {
    const response = await fetch('/audio-manifest.json')
    const manifest = await response.json() as { assets: AudioAsset[] }
    this.assets = manifest.assets ?? []
  }

  initialize() {
    if (this.initialized) return
    this.initialized = true
    document.addEventListener('visibilitychange', () => {
      this.appHidden = document.hidden
      if (this.appHidden) this.pause()
      else this.resume()
    })
  }

  setPreferences(next: Partial<AudioPreferences>) {
    this.preferences = { ...this.preferences, ...next }
    localStorage.setItem('ultimate-chaos-audio', JSON.stringify(this.preferences))
    this.applyVolume()
  }

  getPreferences() { return { ...this.preferences } }

  private applyVolume() {
    if (this.bgm) this.bgm.volume = this.preferences.bgmMuted ? 0 : this.preferences.bgmVolume
  }

  private eligible(context: AudioContext) {
    let assets = this.assets.filter((asset) =>
      asset.type === 'bgm' || asset.type === 'ambient')
    assets = assets.filter((asset) => asset.contexts.includes(context))
    if (!assets.length) assets = this.assets.filter((asset) => asset.type === 'bgm' || asset.type === 'ambient')
    return assets
  }

  setMusicContext(context: AudioContext) {
    if (context === this.context && this.bgm?.paused === false) return
    this.context = context
    this.startNext(context)
  }

  private startNext(context: AudioContext) {
    if (!this.initialized) this.initialize()
    if (!this.preferences.bgmEnabled || this.preferences.bgmMuted || this.appHidden) return
    const eligible = this.eligible(context)
    if (!eligible.length) return
    const choices = eligible.filter((asset) => asset.id !== this.history.at(-1))
    const pool = choices.length ? choices : eligible
    const asset = pool[Math.floor(Math.random() * pool.length)]
    this.history.push(asset.id)
    if (this.history.length > 20) this.history.shift()
    this.fadeTo(asset)
  }

  private fadeTo(asset: AudioAsset) {
    const old = this.bgm
    if (old) {
      const oldVolume = old.volume
      const fade = window.setInterval(() => {
        if (old.volume > 0.05) old.volume = Math.max(0, old.volume - 0.05)
        else {
          window.clearInterval(fade)
          old.pause()
          old.src = ''
        }
      }, 50)
      void oldVolume
    }

    const next = new Audio(asset.path)
    next.loop = false
    next.volume = this.preferences.bgmVolume
    next.preload = 'auto'
    next.onended = () => this.startNext(this.context)
    next.onerror = () => this.startNext(this.context)
    this.bgm = next
    void next.play().catch(() => {})
  }

  playSfx(eventName: string) {
    if (!this.initialized) this.initialize()
    if (!this.preferences.sfxEnabled || this.preferences.sfxMuted) return
    const direct = this.assets.find((asset) => asset.type === 'sfx' && (
      asset.id === eventName || asset.name.toLowerCase().includes(eventName)
    ))
    if (!direct) return
    if (this.sfx) { this.sfx.pause(); this.sfx.currentTime = 0 }
    this.sfx = new Audio(direct.path)
    this.sfx.volume = this.preferences.sfxVolume
    void this.sfx.play().catch(() => {})
  }

  playMusicEvent(event: 'victory' | 'defeat' | 'battle' | 'mystery') {
    this.context = event
    this.startNext(event)
  }

  pause() { this.bgm?.pause(); this.sfx?.pause() }
  resume() {
    if (this.appHidden) return
    if (this.preferences.bgmEnabled && !this.preferences.bgmMuted) void this.bgm?.play().catch(() => {})
  }
  skipTrack() { this.startNext(this.context) }
  getCurrentTrackName() { return this.history.length ? this.history.at(-1) : null }
}

export const audioManager = new AudioManager()

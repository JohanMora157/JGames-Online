import { useEffect, useRef, useState } from 'react'
import { readGameVolume } from './GameLayout'

export function useArcadeAudio() {
  const [muted, setMuted] = useState(() => localStorage.getItem('jgames-muted') === 'true')
  const context = useRef<AudioContext | null>(null)

  useEffect(() => () => {
    const audio = context.current
    context.current = null
    if (audio) void audio.close().catch(() => {})
  }, [])

  function activate() {
    if (!window.AudioContext) return
    context.current ??= new AudioContext()
    void context.current.resume().catch(() => {})
  }

  function toggle() {
    const value = !muted
    setMuted(value)
    localStorage.setItem('jgames-muted', String(value))
    if (!value) activate()
  }

  function tone(frequency: number, duration = .12) {
    const audio = context.current
    const volume = readGameVolume() / 100
    if (!volume || muted || !audio || audio.state !== 'running') return
    const sound = audio.createOscillator()
    const gain = audio.createGain()
    sound.type = 'triangle'
    sound.frequency.value = frequency
    gain.gain.setValueAtTime(Math.max(.001, .055 * volume), audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration)
    sound.connect(gain).connect(audio.destination)
    sound.start()
    sound.stop(audio.currentTime + duration)
  }

  return { muted, activate, toggle, tone }
}

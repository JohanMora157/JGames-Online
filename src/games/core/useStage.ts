import { useEffect, useRef } from 'react'
import Phaser from 'phaser'

export function useStage(width: number, height: number, draw: (art: Phaser.GameObjects.Graphics, delta: number) => void) {
  const target = useRef<HTMLDivElement>(null)
  const render = useRef(draw)
  useEffect(() => { render.current = draw }, [draw])
  useEffect(() => {
    let art: Phaser.GameObjects.Graphics
    const stage = new Phaser.Game({
      type: Phaser.WEBGL, parent: target.current!, width, height,
      backgroundColor: '#111827',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: {
        create(this: Phaser.Scene) { art = this.add.graphics() },
        update(_time: number, delta: number) { art.clear(); render.current(art, Math.min(delta, 80)) },
      },
    })
    return () => stage.destroy(true)
  }, [width, height])
  return target
}

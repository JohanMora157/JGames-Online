import { test, expect } from '@playwright/test'

test('every wheel sector, reel and Plinko path ends on the paid target', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/casino')
  await page.waitForSelector('.casino-card')
  const errors = await page.evaluate(async () => {
    const path = '/tests/casino/render.ts'
    const { h, createRoot, Wheel, Reels, Plinko } = await import(/* @vite-ignore */ path)
    const node = document.createElement('section')
    node.className = 'casino'
    document.body.appendChild(node)
    const root = createRoot(node)
    const errors: string[] = []
    const frame = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()))
    for (let n = 0; n < 37; n++) {
      root.render(h(Wheel, { n }))
      await frame()
      await frame()
      const ball = node.querySelector<SVGCircleElement>('.ball circle')!
      const pocket = [...node.querySelectorAll<SVGTextElement>('.disc text')].find(
        (t) => t.textContent === String(n),
      )!
      const center = new DOMPoint(0, -102)
      const a = center.matrixTransform(ball.getScreenCTM()!)
      const b = center.matrixTransform(pocket.getScreenCTM()!)
      if (Math.hypot(a.x - b.x, a.y - b.y) > 0.5) errors.push('wheel ' + n)
    }
    for (let i = 0; i < 6; i++) {
      root.render(h(Reels, { faces: [i, i, i] }))
      await frame()
      await frame()
      for (const reel of node.querySelectorAll('.reels>div')) {
        const icon = reel.querySelector('[aria-hidden=false] svg')!.getBoundingClientRect()
        const box = reel.getBoundingClientRect()
        if (Math.abs(icon.top + icon.height / 2 - box.top - box.height / 2) > 1) errors.push('reel ' + i)
      }
    }
    for (let i = 0; i <= 8; i++) {
      root.render(h(Plinko, { steps: Array.from({ length: 8 }, (_, k) => Number(k < i)) }))
      await frame()
      await frame()
      const ball = node.querySelector<SVGCircleElement>('.plinko circle[style]')!
      const box = node.querySelectorAll('.plinko rect')[i].getBoundingClientRect()
      const a = ball.getBoundingClientRect()
      if (Math.abs(a.x + a.width / 2 - box.x - box.width / 2) > 1) errors.push('plinko ' + i)
    }
    root.unmount()
    node.remove()
    return errors
  })
  expect(errors).toEqual([])
})

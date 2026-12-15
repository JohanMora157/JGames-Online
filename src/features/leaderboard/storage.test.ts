import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('keeps ten scores, rejects ties and direct client writes, and deduplicates saved runs', async () => {
  const db = new PGlite()
  try {
    await db.exec('create role anon; create role authenticated; create role service_role')
    await db.exec(readFileSync(new URL('../../../supabase/migrations/20261214000100_leaderboards.sql', import.meta.url), 'utf8'))
    await db.exec(readFileSync(new URL('../../../supabase/migrations/20261214000200_rank_quota.sql', import.meta.url), 'utf8'))
    await db.exec(readFileSync(new URL('../../../supabase/migrations/20261214000800_tank_survival.sql', import.meta.url), 'utf8'))
    const board = 'snake:classic:v1'
    await db.exec('set role service_role')
    const run = (id: number) => '00000000-0000-4000-8000-' + id.toString().padStart(12, '0')
    async function submit(id: number, score: number) {
      const { rows } = await db.query<{ status: string }>('select public.insert_top_score($1, $2, $3, $4) status', [board, run(id), 'Arcade', score])
      return rows[0].status
    }
    await Promise.all(Array.from({ length: 20 }, (_, i) => submit(i, i + 1)))
    expect(await submit(18, 999)).toBe('already_saved')
    expect(await submit(21, 11)).toBe('not_eligible')
    await db.exec('set role anon')
    const { rows } = await db.query('select * from public.read_top_scores($1)', [board])
    expect(rows.map(row => Number((row as { score: unknown }).score))).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11])
    expect(Object.keys(rows[0] as object)).toEqual(['rank', 'nickname', 'score'])
    await expect(db.query('select * from public.leaderboard_entries')).rejects.toThrow('permission denied')
    await expect(submit(23, 999)).rejects.toThrow('permission denied')
    await db.exec('reset role')
    expect((await db.query('select * from public.leaderboard_entries')).rows).toHaveLength(10)
    await db.exec('set role service_role')
    for (let i = 1; i <= 13; i++) {
      await db.query('select public.insert_tank_score($1, $2, $3, $4)', [run(100 + i), 'Tank', i * 125, i])
    }
    await db.exec('set role anon')
    const tank = await db.query<{ best_streak: number }>('select * from public.read_tank_scores()')
    expect(tank.rows.map(row => row.best_streak)).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4])
    await expect(db.query('select public.insert_tank_score($1,$2,$3,$4)', [run(150), 'Tank', 125, 1])).rejects.toThrow('permission denied')
  } finally {
    await db.close()
  }
}, 30_000)

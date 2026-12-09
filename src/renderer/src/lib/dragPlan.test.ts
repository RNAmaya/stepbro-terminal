import { describe, expect, it } from 'vitest'
import { planDrop, type DropContext } from './dragPlan'
import type { SidebarProject, SidebarSession } from './sidebarModel'
import { leaf, type LayoutNode } from './layout'

const row = (id: string, order: number, view: number | null = null, extra: { pinned?: boolean; archived?: boolean } = {}): SidebarSession =>
  ({ key: id, id, title: id, status: 'idle', presetId: 'shell', pinned: !!extra.pinned, lastAt: 0, view, session: { order, createdAt: order, archived: !!extra.archived } }) as unknown as SidebarSession

const project = (path: string, sessions: SidebarSession[]): SidebarProject => ({ path, name: path, sessions, archived: [], collapsed: false, lastAt: 0 })

const plan = (over: Partial<DropContext> & Pick<DropContext, 'from' | 'row' | 'model'>) =>
  planDrop({ views: [], dropToSplit: true, rel: 0.5, ...over })

describe('planDrop', () => {
  const a = row('a', 0)
  const b = row('b', 1)
  const c = row('c', 2)
  const model = [project('p', [a, b, c])]

  it('puts two sessions side by side when dropped on the middle of a row', () => {
    expect(plan({ from: 'a', row: b, model, rel: 0.5 }).kind).toBe('join')
  })

  it('reorders at the edges of the row', () => {
    expect(plan({ from: 'a', row: c, model, rel: 0.9 })).toEqual({ kind: 'reorder', ids: ['b', 'c', 'a'], after: true })
    expect(plan({ from: 'c', row: a, model, rel: 0.1 })).toEqual({ kind: 'reorder', ids: ['c', 'a', 'b'], after: false })
  })

  it('only reorders when the setting is off', () => {
    expect(plan({ from: 'a', row: c, model, rel: 0.5, dropToSplit: false }).kind).toBe('reorder')
  })

  it('does not join a session onto itself, an archived row, or one it already shares a view with', () => {
    expect(plan({ from: 'a', row: a, model }).kind).not.toBe('join')
    expect(plan({ from: 'a', row: row('z', 3, null, { archived: true }), model: [project('p', [a, row('z', 3, null, { archived: true })])] }).kind).not.toBe('join')
    const views: LayoutNode[] = [{ kind: 'split', dir: 'row', ratio: 0.5, a: leaf('a'), b: leaf('b') } as LayoutNode]
    expect(plan({ from: 'a', row: b, model, views }).kind).not.toBe('join')
  })

  it('blocks a drag with no source', () => {
    expect(plan({ from: null, row: b, model }).kind).toBe('blocked')
  })

  it('blocks crossing the pinned line', () => {
    const pinned = row('p1', 0, null, { pinned: true })
    expect(plan({ from: 'a', row: pinned, model: [project('p', [pinned, a])], rel: 0.9, dropToSplit: false }).kind).toBe('blocked')
  })

  describe('sessions in a view', () => {
    const x = row('x', 0, 0)
    const y = row('y', 1, 0)
    const z = row('z', 2)
    const boxed = [project('p', [x, y, z])]

    it('lets a session out of its view onto a loose row of its folder, at that spot', () => {
      expect(plan({ from: 'x', row: z, model: boxed, rel: 0.9, dropToSplit: false })).toEqual({ kind: 'leave', ids: ['y', 'z', 'x'], after: true })
    })

    it('lets a session out without moving it when the row is in another folder', () => {
      const other = row('o', 0)
      const m = [project('p', [x, y]), project('q', [other])]
      expect(plan({ from: 'x', row: other, model: m, rel: 0.9, dropToSplit: false })).toEqual({ kind: 'leave', ids: null, after: true })
    })

    it('never takes a session out when it is dropped on its own view, even across folders', () => {
      const other = row('o', 0, 0)
      const m = [project('p', [x]), project('q', [other])]
      const views: LayoutNode[] = [{ kind: 'split', dir: 'row', ratio: 0.5, a: leaf('x'), b: leaf('o') } as LayoutNode]
      for (const rel of [0.1, 0.5, 0.9]) {
        expect(plan({ from: 'x', row: other, model: m, views, rel }).kind).toBe('blocked')
        expect(plan({ from: 'x', row: x, model: m, views, rel }).kind).not.toBe('leave')
      }
    })

    it('keeps reordering inside its own box', () => {
      expect(plan({ from: 'x', row: y, model: boxed, rel: 0.9, dropToSplit: false }).kind).toBe('reorder')
    })

    it('lets a loose session drop only at the edge of a box', () => {
      expect(plan({ from: 'z', row: x, model: boxed, rel: 0.1, dropToSplit: false }).kind).toBe('reorder')
      expect(plan({ from: 'z', row: x, model: boxed, rel: 0.9, dropToSplit: false }).kind).toBe('blocked')
    })
  })
})

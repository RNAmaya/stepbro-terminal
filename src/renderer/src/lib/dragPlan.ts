import { hasLeaf, type LayoutNode } from './layout'
import { movedIds } from './reorder'
import type { SidebarProject, SidebarSession } from './sidebarModel'

export type DropPlan =
  | { kind: 'blocked' }
  | { kind: 'join' }
  | { kind: 'leave'; ids: string[] | null; after: boolean }
  | { kind: 'reorder'; ids: string[] | null; after: boolean }

const JOIN_BAND: [number, number] = [0.3, 0.7]

export interface DropContext {
  from: string | null
  row: SidebarSession
  model: SidebarProject[]
  views: LayoutNode[]
  dropToSplit: boolean
  rel: number
}

const find = (model: SidebarProject[], id: string): SidebarSession | undefined => model.flatMap((p) => p.sessions).find((s) => s.id === id)

export const viewOf = (model: SidebarProject[], id: string): number | null => find(model, id)?.view ?? null

export function planDrop({ from, row, model, views, dropToSplit, rel }: DropContext): DropPlan {
  if (!from) return { kind: 'blocked' }
  const mine = find(model, from)
  const inMiddle = rel >= JOIN_BAND[0] && rel <= JOIN_BAND[1]
  const together = views.some((v) => hasLeaf(v, from) && hasLeaf(v, row.id))
  if (dropToSplit && mine && from !== row.id && !row.session.archived && inMiddle && !together) return { kind: 'join' }

  const after = rel > 0.5
  const project = model.find((p) => p.sessions.some((s) => s.id === row.id))
  const source = project?.sessions.find((s) => s.id === from)
  const order = project && source && source.pinned === row.pinned ? project : null

  if (mine && mine.view !== null && mine.view !== row.view) {
    const ids = order && row.view === null ? movedIds(order.sessions, from, row.id, after) : null
    return { kind: 'leave', ids, after }
  }

  if (!order || !source) return { kind: 'blocked' }
  if (source.view !== row.view) {
    const box = order.sessions.filter((s) => s.view === row.view)
    const edge = after ? box[box.length - 1] : box[0]
    if (edge.id !== row.id) return { kind: 'blocked' }
  }
  return { kind: 'reorder', ids: movedIds(order.sessions, from, row.id, after), after }
}

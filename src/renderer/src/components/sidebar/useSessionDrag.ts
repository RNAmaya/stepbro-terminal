import { useCallback, useEffect, useState } from 'react'
import type React from 'react'
import { useUi } from '@/stores/ui'
import { usePrefs } from '@/stores/prefs'
import { hasLeaf } from '@/lib/layout'
import { planDrop, viewOf, type DropPlan } from '@/lib/dragPlan'
import type { SidebarProject, SidebarSession } from '@/lib/sidebarModel'
import { reorderSessions } from '@/lib/actions'
import { DRAG_TYPE } from '../pane/TerminalPane'

export interface Insert {
  id: string
  after: boolean
}

export function useSessionDrag(model: SidebarProject[], beforeMove: () => void, onMoved: (moved: string, joined?: string) => void) {
  const dragging = useUi((s) => s.dragging)
  const [insert, setInsert] = useState<Insert | null>(null)
  const [join, setJoin] = useState<string | null>(null)
  const dropToSplit = usePrefs((s) => s.prefs?.dropToSplit) ?? true

  useEffect(() => {
    if (!dragging) {
      setInsert(null)
      setJoin(null)
    }
  }, [dragging])

  const sourceOf = useCallback((e: React.DragEvent): string => dragging || e.dataTransfer.getData(DRAG_TYPE), [dragging])

  const plan = useCallback(
    (row: SidebarSession, e: React.DragEvent): DropPlan => {
      const rect = e.currentTarget.getBoundingClientRect()
      const rel = (e.clientY - rect.top) / rect.height
      return planDrop({ from: sourceOf(e) || null, row, model, views: useUi.getState().views, dropToSplit, rel })
    },
    [sourceOf, model, dropToSplit]
  )

  const onDragOver = useCallback(
    (row: SidebarSession, e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
      const p = plan(row, e)
      if (p.kind === 'blocked') {
        setJoin(null)
        return
      }
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setJoin(p.kind === 'join' ? row.id : null)
      const next = p.kind !== 'join' && p.ids ? { id: row.id, after: p.after } : null
      setInsert((prev) => (prev?.id === next?.id && prev?.after === next?.after ? prev : next))
    },
    [plan]
  )

  const clearHints = useCallback(() => {
    setInsert(null)
    setJoin(null)
    useUi.getState().setDragging(null)
  }, [])

  const onDrop = useCallback(
    (row: SidebarSession, e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
      const p = plan(row, e)
      if (p.kind === 'blocked') return
      e.preventDefault()
      e.stopPropagation()
      const from = sourceOf(e)
      clearHints()
      if (p.kind === 'join') {
        beforeMove()
        joinSessions(from, row.id)
        onMoved(from, row.id)
        return
      }
      if (p.kind !== 'leave' && !p.ids) return
      beforeMove()
      if (p.kind === 'leave') {
        useUi.getState().detach(from)
        onMoved(from)
      }
      if (p.ids) reorderSessions(p.ids)
    },
    [plan, sourceOf, clearHints, beforeMove, onMoved]
  )

  const onDragLeave = useCallback((e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    setInsert(null)
    setJoin(null)
  }, [])

  const boxedSource = useCallback(
    (e: React.DragEvent): string | null => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return null
      const from = sourceOf(e)
      return viewOf(model, from) !== null ? from : null
    },
    [sourceOf, model]
  )

  const onBlankOver = useCallback(
    (e: React.DragEvent) => {
      if (!boxedSource(e)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
    },
    [boxedSource]
  )

  const onBlankDrop = useCallback(
    (e: React.DragEvent) => {
      const from = boxedSource(e)
      if (!from) return
      e.preventDefault()
      clearHints()
      beforeMove()
      useUi.getState().detach(from)
      onMoved(from)
    },
    [boxedSource, clearHints, beforeMove, onMoved]
  )

  // Without this, a drop inside a box falls through to the list and breaks the view up.
  const onBoxOver = useCallback(
    (view: number, e: React.DragEvent) => {
      const from = boxedSource(e)
      if (!from || viewOf(model, from) !== view) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'move'
    },
    [boxedSource, model]
  )

  const onBoxDrop = useCallback(
    (view: number, e: React.DragEvent) => {
      const from = boxedSource(e)
      if (!from || viewOf(model, from) !== view) return
      e.preventDefault()
      e.stopPropagation()
      clearHints()
    },
    [boxedSource, model, clearHints]
  )

  return { insert, join, onBoxOver, onBoxDrop, onBlankOver, onBlankDrop, onDragOver, onDrop, onDragLeave }
}

// A session that was never opened has no view to join yet.
function joinSessions(from: string, target: string): void {
  const ui = useUi.getState()
  if (!ui.views.some((v) => hasLeaf(v, target))) ui.setActive(target)
  ui.dropSession(from, target, 'right')
}

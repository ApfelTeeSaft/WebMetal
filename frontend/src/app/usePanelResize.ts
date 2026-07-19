import { useCallback } from 'react'
import type { PointerEvent as ReactPointerEvent, KeyboardEvent } from 'react'

import { useAppStore, type PanelSide } from './store'

/**
 * Pointer + keyboard resize behavior for a panel divider.
 *
 * `grow` is the drag direction (in the panel's axis) that makes the panel
 * larger: +1 when dragging right/down grows it (toolbox), -1 when dragging
 * left/up grows it (inspector, bottom panel).
 */
export function usePanelResize(side: PanelSide, grow: 1 | -1) {
  const setPanelSize = useAppStore((s) => s.setPanelSize)
  const axis = side === 'bottom' ? 'y' : 'x'

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault()
      const target = event.currentTarget
      target.setPointerCapture(event.pointerId)
      const startPos = axis === 'x' ? event.clientX : event.clientY
      const startSize = useAppStore.getState().panelSize[side]

      const onMove = (move: globalThis.PointerEvent) => {
        const pos = axis === 'x' ? move.clientX : move.clientY
        setPanelSize(side, startSize + grow * (pos - startPos))
      }
      const onUp = () => {
        target.removeEventListener('pointermove', onMove)
        target.removeEventListener('pointerup', onUp)
        target.removeEventListener('pointercancel', onUp)
      }
      target.addEventListener('pointermove', onMove)
      target.addEventListener('pointerup', onUp)
      target.addEventListener('pointercancel', onUp)
    },
    [axis, grow, setPanelSize, side],
  )

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const step = 16
      const size = useAppStore.getState().panelSize[side]
      const growKey = axis === 'x' ? 'ArrowRight' : 'ArrowDown'
      const shrinkKey = axis === 'x' ? 'ArrowLeft' : 'ArrowUp'
      if (event.key === growKey) {
        setPanelSize(side, size + grow * step)
        event.preventDefault()
      } else if (event.key === shrinkKey) {
        setPanelSize(side, size - grow * step)
        event.preventDefault()
      }
    },
    [axis, grow, setPanelSize, side],
  )

  return { onPointerDown, onKeyDown }
}

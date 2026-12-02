import { createContext, useContext, useEffect, useRef, type RefObject } from 'react'
import { drawDigitCorner } from './drawDigitCorner'
// import { drawSquareCorner } from './cornerRenderer'

/** Supply a drawing callback above any board (or above the entire game). */
export const CornerRendererContext = createContext(drawDigitCorner)
// export const CornerRendererContext = createContext(drawSquareCorner)

/** Repaint on appearance changes without restarting a Pixi application or its game. */
export function useCornerRenderer(redraw: RefObject<(() => void) | null>) {
  const renderer = useContext(CornerRendererContext)
  const current = useRef(renderer)
  useEffect(() => {
    current.current = renderer
    redraw.current?.()
  }, [renderer, redraw])
  return current
}

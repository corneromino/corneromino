import { createContext, useContext, useEffect, useRef, type RefObject } from 'react'
import { drawSquareCorner } from './cornerRenderer'
import { createDigitSpriteRenderer, createDigitTextures, drawDigitCorner } from './drawDigitCorner'
import type { CornerRenderer } from './cornerRenderer'

/** Supply a drawing callback above any board (or above the entire game). */
export const CornerRendererContext = createContext(drawSquareCorner)

/** Repaint on appearance changes without restarting a Pixi application or its game. */
export function useCornerRenderer(redraw: RefObject<(() => void) | null>) {
  const renderer = useContext(CornerRendererContext)
  const current = useRef(renderer)
  const selectedRenderer = useRef(renderer)
  const digitRenderer = useRef<CornerRenderer | null>(null)
  useEffect(() => {
    selectedRenderer.current = renderer
    current.current = renderer === drawDigitCorner ? digitRenderer.current ?? renderer : renderer
    redraw.current?.()
  }, [renderer, redraw])
  useEffect(() => {
    let disposed = false
    let textures: ReturnType<typeof createDigitTextures> | undefined
    // Load the font before rasterizing; don't permanently cache a fallback font.
    const fontReady = document.fonts?.load('900 256px Pixform') ?? Promise.resolve()
    void fontReady.then(() => {
      if (disposed) return
      textures = createDigitTextures()
      digitRenderer.current = createDigitSpriteRenderer(textures)
      if (selectedRenderer.current === drawDigitCorner) {
        current.current = digitRenderer.current
        redraw.current?.()
      }
    }).catch((error: unknown) => {
      if (!disposed) console.error('Unable to prepare digit textures; using text rendering.', error)
    })
    return () => {
      disposed = true
      digitRenderer.current = null
      if (textures) for (const texture of Object.values(textures)) texture.destroy(true)
    }
  }, [redraw])
  return current
}

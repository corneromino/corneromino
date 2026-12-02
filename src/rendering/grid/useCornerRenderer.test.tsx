// @vitest-environment jsdom
import { createRef, type ReactNode } from 'react'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CornerRendererContext, useCornerRenderer } from './useCornerRenderer'
import { drawDigitCorner } from './drawDigitCorner'

const mocks = vi.hoisted(() => ({ sets: [] as Array<Record<string, { destroy: ReturnType<typeof vi.fn> }>>, renderers: [] as Array<() => void> }))
vi.mock('./drawDigitCorner', async (importOriginal) => {
  const original = await importOriginal<typeof import('./drawDigitCorner')>()
  return {
    ...original,
    createDigitTextures: () => {
      const textures = Object.fromEntries(['top-right', 'bottom-right', 'bottom-left', 'top-left'].map((corner) => [corner, { destroy: vi.fn() }]))
      mocks.sets.push(textures)
      return textures
    },
    createDigitSpriteRenderer: () => {
      const renderer = () => undefined
      mocks.renderers.push(renderer)
      return renderer
    },
  }
})

afterEach(() => {
  cleanup()
  mocks.sets.length = 0
  mocks.renderers.length = 0
})

it('creates separate digit textures for each grid and releases each set on unmount', async () => {
  const wrapper = ({ children }: { children: ReactNode }) => <CornerRendererContext.Provider value={drawDigitCorner}>{children}</CornerRendererContext.Provider>
  const firstRedraw = vi.fn()
  const secondRedraw = vi.fn()
  const first = renderHook(() => useCornerRenderer({ current: firstRedraw }), { wrapper })
  const second = renderHook(() => useCornerRenderer({ current: secondRedraw }), { wrapper })
  await waitFor(() => expect(mocks.sets).toHaveLength(2))
  expect(first.result.current.current).toBe(mocks.renderers[0])
  expect(second.result.current.current).toBe(mocks.renderers[1])
  expect(firstRedraw).toHaveBeenCalled()
  expect(secondRedraw).toHaveBeenCalled()
  first.unmount()
  for (const texture of Object.values(mocks.sets[0])) expect(texture.destroy).toHaveBeenCalledWith(true)
  for (const texture of Object.values(mocks.sets[1])) expect(texture.destroy).not.toHaveBeenCalled()
  second.unmount()
  for (const texture of Object.values(mocks.sets[1])) expect(texture.destroy).toHaveBeenCalledWith(true)
})

it('does not create textures after a grid closes before its font has loaded', async () => {
  let finishLoading: () => void = () => undefined
  const loading = new Promise<FontFace[]>((resolve) => { finishLoading = () => resolve([]) })
  const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load: () => loading } })
  const redraw = createRef<() => void>()
  const grid = renderHook(() => useCornerRenderer(redraw))
  grid.unmount()
  finishLoading()
  await loading
  expect(mocks.sets).toHaveLength(0)
  if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
  else Reflect.deleteProperty(document, 'fonts')
})

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { useContext } from 'react'
import { generateTetrominoPlacementsV2 } from '@/game/placementV2'
import { resetCareerProgress } from '@/lib/db'
import { drawSquareCorner } from '@/rendering/grid/cornerRenderer'
import { drawDigitCorner } from '@/rendering/grid/drawDigitCorner'
import { CornerRendererContext } from '@/rendering/grid/useCornerRenderer'
import { CORNER_APPEARANCE_STORAGE_KEY, CornerAppearanceProvider } from './CornerAppearanceProvider'
import { Settings } from './Settings'

const canvasProps = vi.hoisted(() => ({ current: null as null | { config: { columns: number; rows: number; tetrominoCount: number }; interactive: boolean; pieces: readonly unknown[] }, renderer: null as unknown }))
vi.mock('@/game/placementV2', () => ({ generateTetrominoPlacementsV2: vi.fn() }))
vi.mock('@/lib/db', () => ({ resetCareerProgress: vi.fn() }))
vi.mock('@/features/main-menu/TetrominoBackground', () => ({ TetrominoBackground: () => null }))
vi.mock('@/features/play/GameGridCanvas', () => ({
  GameGridCanvas: (props: NonNullable<typeof canvasProps.current>) => {
    canvasProps.current = props
    canvasProps.renderer = useContext(CornerRendererContext)
    return <div data-testid="preview-canvas" />
  },
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en', changeLanguage: vi.fn() } }) }))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  canvasProps.current = null
  canvasProps.renderer = null
  localStorage.clear()
})

it('opens a lazily generated preview and retains the board when collapsed', async () => {
  const pieces = Array.from({ length: 5 }, (_, id) => ({ id, kind: 'O' as const, cells: [] }))
  vi.mocked(generateTetrominoPlacementsV2).mockResolvedValue(pieces)
  render(<CornerAppearanceProvider><MemoryRouter><Settings /></MemoryRouter></CornerAppearanceProvider>)
  const toggle = screen.getByRole('button', { name: 'settings.appearance' })
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(generateTetrominoPlacementsV2).not.toHaveBeenCalled()

  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  await screen.findByTestId('preview-canvas')
  expect(generateTetrominoPlacementsV2).toHaveBeenCalledWith(expect.objectContaining({ columns: 7, rows: 7, tetrominoCount: 5 }), expect.anything())
  expect(canvasProps.current).toEqual(expect.objectContaining({ interactive: false, pieces }))
  fireEvent.click(toggle)
  expect(screen.queryByTestId('preview-canvas')).toBeNull()
  fireEvent.click(toggle)
  expect(screen.getByTestId('preview-canvas')).toBeTruthy()
  expect(generateTetrominoPlacementsV2).toHaveBeenCalledTimes(1)
  expect(canvasProps.current?.pieces).toBe(pieces)
})

it('offers a retry if preview generation fails', async () => {
  vi.mocked(generateTetrominoPlacementsV2).mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce([])
  render(<CornerAppearanceProvider><MemoryRouter><Settings /></MemoryRouter></CornerAppearanceProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'settings.appearance' }))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'settings.previewRetry' }))
  await waitFor(() => expect(screen.getByTestId('preview-canvas')).toBeTruthy())
  expect(generateTetrominoPlacementsV2).toHaveBeenCalledTimes(2)
})

it('shows language first and keeps the reset inside the collapsed progression section', async () => {
  render(<CornerAppearanceProvider><MemoryRouter><Settings /></MemoryRouter></CornerAppearanceProvider>)
  const language = screen.getByText('settings.language')
  const appearance = screen.getByRole('button', { name: 'settings.appearance' })
  const progression = screen.getByRole('button', { name: 'settings.progression' })
  expect(language.compareDocumentPosition(appearance) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(appearance.compareDocumentPosition(progression) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(progression.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('button', { name: 'settings.resetCareerProgress' })).toBeNull()
  fireEvent.click(progression)
  expect(progression.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'settings.resetCareerProgress' }))
  await waitFor(() => expect(resetCareerProgress).toHaveBeenCalledTimes(1))
  fireEvent.click(progression)
  expect(screen.queryByRole('button', { name: 'settings.resetCareerProgress' })).toBeNull()
})

it('updates the preview immediately and remembers the appearance for later visits', async () => {
  const pieces = Array.from({ length: 5 }, (_, id) => ({ id, kind: 'O' as const, cells: [] }))
  vi.mocked(generateTetrominoPlacementsV2).mockResolvedValue(pieces)
  const view = render(<CornerAppearanceProvider><MemoryRouter><Settings /></MemoryRouter></CornerAppearanceProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'settings.appearance' }))
  await screen.findByTestId('preview-canvas')
  expect(canvasProps.renderer).toBe(drawSquareCorner)
  expect(screen.getByRole('button', { name: 'settings.corner' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'settings.digit' }))
  expect(screen.getByRole('button', { name: 'settings.digit' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: 'settings.corner' }).getAttribute('aria-pressed')).toBe('false')
  expect(canvasProps.renderer).toBe(drawDigitCorner)
  expect(canvasProps.current?.pieces).toBe(pieces)
  expect(generateTetrominoPlacementsV2).toHaveBeenCalledTimes(1)
  expect(localStorage.getItem(CORNER_APPEARANCE_STORAGE_KEY)).toBe('digit')

  view.unmount()
  render(<CornerAppearanceProvider><MemoryRouter><Settings /></MemoryRouter></CornerAppearanceProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'settings.appearance' }))
  await screen.findByTestId('preview-canvas')
  expect(screen.getByRole('button', { name: 'settings.digit' }).getAttribute('aria-pressed')).toBe('true')
  expect(canvasProps.renderer).toBe(drawDigitCorner)
  fireEvent.click(screen.getByRole('button', { name: 'settings.corner' }))
  expect(canvasProps.renderer).toBe(drawSquareCorner)
  expect(localStorage.getItem(CORNER_APPEARANCE_STORAGE_KEY)).toBe('corner')
})

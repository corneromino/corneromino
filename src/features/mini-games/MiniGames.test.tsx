// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { MiniGames } from './MiniGames'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, values?: { count?: number }) => key === 'miniGames.players' ? `${values?.count} players` : key }),
}))
vi.mock('@/features/main-menu/TetrominoBackground', () => ({ TetrominoBackground: () => null }))

afterEach(cleanup)

it('filters games by player count and restores them when returning to one player', () => {
  render(<MemoryRouter><MiniGames /></MemoryRouter>)
  const plus = screen.getByRole('button', { name: 'miniGames.increasePlayers' })
  const minus = screen.getByRole('button', { name: 'miniGames.decreasePlayers' })

  expect(screen.getByRole('button', { name: 'mainMenu.cascade' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'classic.infinite' })).toBeTruthy()

  fireEvent.click(plus)
  expect(screen.getByText('2 players')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'mainMenu.cascade' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'classic.infinite' })).toBeNull()

  fireEvent.click(minus)
  expect(screen.getByText('1 players')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'mainMenu.cascade' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'classic.infinite' })).toBeTruthy()
})

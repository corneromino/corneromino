// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerCountController } from './PlayerCountController'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, values?: { count?: number }) => key === 'miniGames.players' ? `${values?.count} players` : key }),
}))

afterEach(cleanup)

describe('mini-game player count', () => {
  it('keeps matching borders while enforcing the minimum player count', () => {
    function Example() {
      const [count, setCount] = useState(1)
      return <PlayerCountController playerCount={count} onPlayerCountChange={setCount} />
    }
    render(<Example />)
    const minus = screen.getByRole('button', { name: 'miniGames.decreasePlayers' }) as HTMLButtonElement
    const plus = screen.getByRole('button', { name: 'miniGames.increasePlayers' })
    const label = screen.getByText('1 players')
    expect(minus.disabled).toBe(true)
    for (const element of [minus, label, plus]) {
      expect(element.style.getPropertyValue('--depth-border-width')).toBe('4px')
      expect(element.style.getPropertyValue('--depth-border-color')).toBe('#713324')
    }
    fireEvent.click(plus)
    expect(screen.getByText('2 players')).toBeTruthy()
    expect(minus.disabled).toBe(false)
    fireEvent.click(minus)
    expect(screen.getByText('1 players')).toBeTruthy()
    expect(minus.disabled).toBe(true)
  })
})

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './dropdown-menu'

afterEach(cleanup)

it('keeps menu items keyboard-accessible inside the scrolling content layer', async () => {
  const onSelect = vi.fn()
  render(
    <DropdownMenu>
      <DropdownMenuTrigger>Open menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={onSelect}>Choose item</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  )

  fireEvent.keyDown(screen.getByRole('button', { name: 'Open menu' }), { key: 'ArrowDown' })
  const item = await screen.findByRole('menuitem', { name: 'Choose item' })
  expect(item.parentElement?.className).toBe('dropdown-menu-items')
  fireEvent.keyDown(item, { key: 'Enter' })
  expect(onSelect).toHaveBeenCalledOnce()
})

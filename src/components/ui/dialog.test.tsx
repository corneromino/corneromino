// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog'

afterEach(cleanup)

it('keeps the layered face and floating content visible in a dialog', () => {
  render(
    <Dialog open>
      <DialogContent floatingContent={<div>Floating content</div>}>
        <DialogTitle>Result</DialogTitle>
        <DialogDescription>Completed</DialogDescription>
      </DialogContent>
    </Dialog>,
  )

  const dialog = screen.getByRole('dialog', { name: 'Result' })
  expect(dialog.className).toContain('!overflow-visible')
  expect(dialog.className).toContain('before:bottom-[var(--depth-visible-band)]')
  expect(dialog.className).not.toContain('after:!hidden')
  expect(screen.getByText('Floating content').parentElement).toBe(dialog)
  expect(screen.getByText('Completed').closest('.dialog-content-surface')).toBeTruthy()
})

it('uses the same depth treatment for a dialog without floating content', () => {
  render(
    <Dialog open>
      <DialogContent>
        <DialogTitle>Confirmation</DialogTitle>
        <DialogDescription>Continue?</DialogDescription>
      </DialogContent>
    </Dialog>,
  )

  const dialog = screen.getByRole('dialog', { name: 'Confirmation' })
  expect(dialog.classList.contains('depth-surface')).toBe(true)
  expect(dialog.className).not.toContain('!overflow-visible')
  expect(dialog.style.getPropertyValue('--depth-size')).toBe('8px')
})

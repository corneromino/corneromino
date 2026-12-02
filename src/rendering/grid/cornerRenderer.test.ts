import { Graphics, Text } from 'pixi.js'
import { describe, expect, it, vi } from 'vitest'
import { CornerLayer, drawSquareCorner, type CornerClue } from './cornerRenderer'
import { drawDigitCorner } from './drawDigitCorner'

const clue: CornerClue = {
  corner: 'top-right', column: 7, row: -4,
  bounds: { x: 100, y: 200, width: 40, height: 60 },
  color: 0x713324, alpha: 0.72, size: 12, paddingX: 4, paddingY: 6,
}

describe('corner rendering', () => {
  it.each([
    ['top-left', 104, 206],
    ['top-right', 124, 206],
    ['bottom-right', 124, 242],
    ['bottom-left', 104, 242],
  ] as const)('places the square at %s inside the supplied bounds', (corner, x, y) => {
    const graphics = new Graphics()
    const rect = vi.spyOn(graphics, 'roundRect')
    const fill = vi.spyOn(graphics, 'fill')
    const getObjectLayer = vi.fn()
    drawSquareCorner({ ...clue, corner, graphics, getObjectLayer })
    expect(rect).toHaveBeenCalledWith(x, y, clue.size, clue.size, expect.any(Number))
    expect(fill).toHaveBeenCalledWith({ color: clue.color, alpha: clue.alpha })
    expect(getObjectLayer).not.toHaveBeenCalled()
    graphics.destroy()
  })

  it('uses the visual position for an in-flight square', () => {
    const graphics = new Graphics()
    const rect = vi.spyOn(graphics, 'roundRect')
    drawSquareCorner({ ...clue, graphics, getObjectLayer: vi.fn(), animatedPosition: { x: 0.5, y: 0.25 } })
    expect(rect).toHaveBeenCalledWith(114, 215, clue.size, clue.size, expect.any(Number))
    graphics.destroy()
  })

  it('lets a replacement draw centered text, retain it by cell and release stale objects', () => {
    const target = new CornerLayer()
    target.begin(drawDigitCorner)
    target.draw(clue)
    target.draw({ ...clue, column: 8 })
    target.end()
    const [graphics, first, second] = target.children
    // The override draws the whole clue; no default square underneath its text.
    expect((graphics as Graphics).context.instructions).toHaveLength(0)
    const label = first.children[0] as Text
    expect(label.text).toBe('1')
    expect(label.style.fontFamily).toBe('Pixform')
    expect(label.style.trim).toBe(true)
    expect(label.style.fill).toBe(clue.color)
    expect(label.alpha).toBe(clue.alpha)
    expect(label.anchor.x).toBe(0.5)
    expect(label.anchor.y).toBe(0.5)
    target.drawSingle(drawDigitCorner, { ...clue, corner: 'bottom-right', animatedPosition: { x: 1, y: 0.5 } })
    expect(first.children[0]).toBe(label)
    expect(label.text).toBe('2')
    expect([label.x, label.y]).toEqual([120, 230])
    expect(second.destroyed).toBe(true)

    target.drawSingle(drawSquareCorner, clue)
    expect(label.destroyed).toBe(true)
    expect(target.children).toEqual([graphics])
    target.destroy({ children: true })
  })

  it.each([
    ['top-right', '1'],
    ['bottom-right', '2'],
    ['bottom-left', '3'],
    ['top-left', '4'],
  ] as const)('draws %s as centered digit %s', (corner, expected) => {
    const target = new CornerLayer()
    target.drawSingle(drawDigitCorner, { ...clue, corner })
    const label = target.children[1].children[0] as Text
    expect(label.text).toBe(expected)
    expect([label.x, label.y]).toEqual([120, 230])
    target.destroy({ children: true })
  })

})

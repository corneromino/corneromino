import { Container, Graphics } from 'pixi.js'
import type { CellCorner } from '@/game/gameConfig'
import type { TetrominoKind } from '@/game/tetrominoes'
import { getGridCornerSquircleRadius } from './gridSquircle'

export interface CornerClue {
  corner: CellCorner
  column: number
  row: number
  pieceKind?: TetrominoKind
  /** Bounds in the drawing target's coordinates, including any current cell scaling. */
  bounds: { x: number; y: number; width: number; height: number }
  /** Optional visual position between corners, normalized from top-left (0,0) to bottom-right (1,1). */
  animatedPosition?: { x: number; y: number } | null
  color: number
  alpha: number
  size: number
  paddingX: number
  paddingY: number
}

export interface CornerDrawing extends CornerClue {
  /** Append vector commands; the board owns clearing this (possibly batched) target. */
  graphics: Graphics
  /** A retained, cell-specific layer for Text, Sprite, etc., in the same coordinates as bounds. */
  getObjectLayer: () => Container
}

export type CornerRenderer = (drawing: CornerDrawing) => void

export function cornerAnchor(corner: CellCorner) {
  return {
    x: corner === 'top-right' || corner === 'bottom-right' ? 1 : 0,
    y: corner === 'bottom-left' || corner === 'bottom-right' ? 1 : 0,
  }
}

export const drawSquareCorner: CornerRenderer = ({ graphics, bounds, corner, animatedPosition, size, paddingX, paddingY, color, alpha }) => {
  const anchor = animatedPosition ?? cornerAnchor(corner)
  const x = bounds.x + paddingX + anchor.x * (bounds.width - 2 * paddingX - size)
  const y = bounds.y + paddingY + anchor.y * (bounds.height - 2 * paddingY - size)
  graphics.roundRect(x, y, size, size, getGridCornerSquircleRadius(size)).fill({ color, alpha })
}

/** One drawing pass can contain a single animated piece or an entire grid of clues. */
export class CornerLayer extends Container {
  private readonly graphics = this.addChild(new Graphics())
  private objects?: Map<string, { layer: Container; pass: number }>
  private pass = 0
  private renderer: CornerRenderer = drawSquareCorner

  begin(renderer: CornerRenderer) {
    this.graphics.clear()
    this.pass++
    if (renderer !== this.renderer && this.objects) {
      for (const { layer } of this.objects.values()) layer.destroy({ children: true })
      this.objects.clear()
    }
    this.renderer = renderer
  }

  draw(clue: CornerClue) {
    this.renderer({
      ...clue,
      graphics: this.graphics,
      getObjectLayer: () => this.objectLayer(clue.column, clue.row),
    })
  }

  private objectLayer(column: number, row: number) {
    const key = `${column},${row}`
    this.objects ??= new Map()
    let entry = this.objects.get(key)
    if (!entry) {
      entry = { layer: this.addChild(new Container()), pass: this.pass }
      this.objects.set(key, entry)
    }
    entry.pass = this.pass
    return entry.layer
  }

  end() {
    if (!this.objects) return
    for (const [key, entry] of this.objects) {
      if (entry.pass === this.pass) continue
      entry.layer.destroy({ children: true })
      this.objects.delete(key)
    }
  }

  drawSingle(renderer: CornerRenderer, clue: CornerClue) {
    this.begin(renderer)
    this.draw(clue)
    this.end()
  }
}

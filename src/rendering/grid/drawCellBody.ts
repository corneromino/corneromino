import type { Graphics } from 'pixi.js'

export interface CellBodyStyle {
  fillColor: number
  borderColor: number
  borderSize: number
  borderRadius: number
  innerRadius?: number
  outline?: { color: number; width: number; inset: number }
}

export function drawCellBody(graphics: Graphics, x: number, y: number, width: number, height: number, style: CellBodyStyle) {
  const inset = style.borderSize
  graphics.roundRect(x, y, width, height, style.borderRadius).fill(style.borderColor)
  graphics.roundRect(x + inset, y + inset, width - inset * 2, height - inset * 2, style.innerRadius ?? Math.max(0, style.borderRadius - inset)).fill(style.fillColor)
  if (style.outline) {
    const { inset: outlineInset, color, width: strokeWidth } = style.outline
    const innerRadius = style.innerRadius ?? Math.max(0, style.borderRadius - inset)
    graphics.roundRect(
      x + outlineInset,
      y + outlineInset,
      width - outlineInset * 2,
      height - outlineInset * 2,
      Math.max(0, innerRadius - outlineInset),
    ).stroke({ color, width: strokeWidth })
  }
}

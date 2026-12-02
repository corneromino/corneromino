import { CanvasSource, CanvasTextGenerator, Sprite, Text, TextStyle, Texture } from 'pixi.js'
import type { CellCorner } from '@/game/gameConfig'
import type { CornerRenderer } from './cornerRenderer'

export const CORNER_DIGITS: Record<CellCorner, string> = {
  'top-right': '1',
  'bottom-right': '2',
  'bottom-left': '3',
  'top-left': '4',
}

const TEXTURE_FONT_SIZE = 256

/** Fallback while the grid's shared textures are being prepared. */
export const drawDigitCorner: CornerRenderer = ({ bounds, corner, color, alpha, getObjectLayer }) => {
  const layer = getObjectLayer()
  let digit = layer.children[0] as Text | undefined
  if (!digit) {
    digit = layer.addChild(new Text({
      resolution: 10,
      style: {
        fontFamily: 'Pixform',
        fontWeight: '900',
        // Center the visible glyph rather than Pixform's asymmetric text box.
        trim: true,
      },
    }))
    digit.anchor.set(0.5)
  }

  digit.text = CORNER_DIGITS[corner]
  digit.style.fontSize = Math.min(bounds.width, bounds.height) * 0.6
  digit.style.fill = color
  digit.alpha = alpha
  digit.position.set(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
}

/** Create the four textures for one grid. The caller owns and destroys them. */
export function createDigitTextures(): Record<CellCorner, Texture> {
  const style = new TextStyle({ fontFamily: 'Pixform', fontWeight: '900', fontSize: TEXTURE_FONT_SIZE, fill: 0xffffff, trim: true })
  const textures = {} as Record<CellCorner, Texture>
  try {
    for (const corner of Object.keys(CORNER_DIGITS) as CellCorner[]) {
      const { canvasAndContext, frame } = CanvasTextGenerator.getCanvasAndContext({ text: CORNER_DIGITS[corner], style, resolution: 1 })
      try {
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, frame.width)
        canvas.height = Math.max(1, frame.height)
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Unable to create digit texture canvas')
        context.drawImage(canvasAndContext.canvas as HTMLCanvasElement | OffscreenCanvas, frame.x, frame.y, frame.width, frame.height, 0, 0, frame.width, frame.height)
        textures[corner] = new Texture({ source: new CanvasSource({ resource: canvas }) })
      } finally {
        CanvasTextGenerator.returnCanvasAndContext(canvasAndContext)
      }
    }
    return textures
  } catch (error) {
    for (const texture of Object.values(textures)) texture.destroy(true)
    throw error
  }
}

/** Draw with one grid's textures; each cell retains its own lightweight sprite. */
export function createDigitSpriteRenderer(textures: Record<CellCorner, Texture>): CornerRenderer {
  return ({ bounds, corner, color, alpha, getObjectLayer }) => {
    const layer = getObjectLayer()
    let digit = layer.children[0] as Sprite | undefined
    if (!digit) {
      digit = layer.addChild(new Sprite(textures[corner]))
      digit.anchor.set(0.5)
    }
    digit.texture = textures[corner]
    digit.scale.set(Math.min(bounds.width, bounds.height) * 0.6 / TEXTURE_FONT_SIZE)
    digit.tint = color
    digit.alpha = alpha
    digit.position.set(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  }
}

import { Text } from 'pixi.js'
import type { CellCorner } from '@/game/gameConfig'
import type { CornerRenderer } from './cornerRenderer'

const CORNER_DIGITS: Record<CellCorner, string> = {
  'top-right': '1',
  'bottom-right': '2',
  'bottom-left': '3',
  'top-left': '4',
}

/** Draw the logical corner as a centered digit, independently of corner motion. */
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

import { useEffect, useRef, useState } from 'react'
import { Application, Container, Graphics, Text } from 'pixi.js'
import { gsap } from 'gsap'
import { ShockwaveFilter } from 'pixi-filters'
import { GAME_COLORS, SELECTED_CELL_BACKGROUND_COLOR, SELECTED_CELL_BORDER_COLOR } from '@/rendering/colors'
import { drawCellBody } from '@/rendering/grid/drawCellBody'
import { CornerLayer } from '@/rendering/grid/cornerRenderer'
import { useCornerRenderer } from '@/rendering/grid/useCornerRenderer'
import { getGridSquircleRadius } from '@/rendering/grid/gridSquircle'
import { CELL_CORNERS } from '@/game/gameConfig'
import { GridSurface } from '@/rendering/grid/GridSurface'
import { attachGridInput } from '@/rendering/grid/gridInput'
import { PixiCanvasHost } from '@/rendering/pixi/PixiCanvasHost'
import { CanvasStartupError } from '@/rendering/pixi/CanvasStartupError'
import { getVsNextTurnPreviewCells, getVsTargetedCells, VS_PLAYERS, type VsCorner, type VsLocalGameState, type VsPlayerId } from './vsLocalGame'
import { createVsPlacementInput } from './vsPlacementInput'
import { createVsCornerTransition, type VsCornerPosition } from './vsCornerTransition'
import { createVsSelectionTransition } from './vsSelectionTransition'
import { getVsLockedShapeBridges } from './vsLockedShapeBridges'
import { CASCADE_LOCK_EFFECTS } from '@/features/cascade/cascadeEffects'
import { VS_LOCAL_DEFAULT_BOARD_SIZE } from './vsLocalConfig'
import { getVsBaseCellColor, isVsCheckerboardCell, VS_CHECKERBOARD_CELL_COLOR } from './vsCheckerboard'
import { drawVsCellOverlay, VS_CELL_BORDER_SIZE } from './drawVsCellOverlay'
import { drawCellBorder, getCellSelectionProgress, getSelectionBorderAlpha, getSelectionBorderSize, mixSelectionColor } from '@/rendering/grid/selectedCellBorder'

const TARGET_DOT_RADIUS_RATIO = 0.15
const TARGET_DOT_ALPHA = 0.5
const NEXT_OPPONENT_PREVIEW_ALPHA = 0.32
const COORDINATE_FONT_SIZE = 24
const PENDING_CELL_COLOR = 0x5fc47a

interface CoordinateLabel {
  kind: 'column' | 'row'
  index: number
  text: Text
  backgroundColor?: number
}

interface VsLocalCanvasProps {
  game: VsLocalGameState
  onCellTap: (column: number, row: number) => void
  onAim: (column: number, row: number, corner: VsCorner) => void
}

function drawPlacement(graphics: Graphics, corners: CornerLayer, surface: GridSurface, column: number, row: number, corner: VsCorner, pending: boolean, lockedBy?: VsPlayerId, markerPosition?: VsCornerPosition | null, scale = 1, selectionProgress?: number) {
  const screenPosition = surface.cellToScreen(column, row)
  const { cellHeight, cellWidth } = surface.metrics
  const width = cellWidth * scale
  const height = cellHeight * scale
  const x = screenPosition.x + (cellWidth - width) / 2
  const y = screenPosition.y + (cellHeight - height) / 2
  const cellSize = Math.min(width, height)
  const borderSize = getSelectionBorderSize(VS_CELL_BORDER_SIZE * scale, selectionProgress ?? 0, cellSize)
  const borderRadius = getGridSquircleRadius(cellSize)
  drawCellBody(graphics, x, y, width, height, {
    fillColor: mixSelectionColor(pending ? PENDING_CELL_COLOR : lockedBy === undefined ? getVsBaseCellColor(column, row) : VS_PLAYERS[lockedBy].lockedColor, SELECTED_CELL_BACKGROUND_COLOR, selectionProgress ?? 0),
    borderColor: GAME_COLORS.cellBorder,
    borderSize,
    borderRadius,
  })
  if (selectionProgress !== undefined) {
    drawCellBorder(graphics, x, y, width, height, borderSize, borderRadius, SELECTED_CELL_BORDER_COLOR, getSelectionBorderAlpha(selectionProgress))
  }
  corners.draw({
    column, row, corner: CELL_CORNERS[corner], bounds: { x, y, width, height },
    animatedPosition: markerPosition,
    color: mixSelectionColor(GAME_COLORS.cornerMarker, GAME_COLORS.cellFill, selectionProgress ?? 0),
    alpha: 1,
    size: width * 0.45,
    paddingX: Math.max(3, cellWidth * 0.12) * scale,
    paddingY: Math.max(3, cellHeight * 0.12) * scale,
  })
}

export function VsLocalCanvas(props: VsLocalCanvasProps) {
  const [startupFailed, setStartupFailed] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef(props.game)
  const onCellTapRef = useRef(props.onCellTap)
  const onAimRef = useRef(props.onAim)
  const drawRef = useRef<(() => void) | null>(null)
  const cornerRenderer = useCornerRenderer(drawRef)

  useEffect(() => {
    gameRef.current = props.game
    drawRef.current?.()
  }, [props.game])

  useEffect(() => {
    onCellTapRef.current = props.onCellTap
  }, [props.onCellTap])

  useEffect(() => {
    onAimRef.current = props.onAim
  }, [props.onAim])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    setStartupFailed(false)

    const app = new Application()
    const pieces = new Graphics()
    const placedCorners = new CornerLayer()
    const joins = new Graphics()
    const pendingLayer = new Graphics()
    const pendingCorners = new CornerLayer()
    const checkerboard = new Graphics()
    const lockImpactLayer = new Container()
    const coordinateLabels: CoordinateLabel[] = []
    let surface: GridSurface | undefined
    let detachInput: (() => void) | undefined
    let previousGame: VsLocalGameState | undefined
    let previousLockedCellKeys = new Set<string>()
    const lockWaves = new Set<ShockwaveFilter>()
    const gridShakeMotion = { time: 0 }
    const impactMotions = new Set<{ time: number }>()
    const boardSize = gameRef.current.boardSize ?? VS_LOCAL_DEFAULT_BOARD_SIZE
    const pendingTransition = createVsCornerTransition(
      () => drawPending(),
      () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    )
    const selectionTransition = createVsSelectionTransition(
      () => draw(),
      () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    )

    function drawPending() {
      pendingLayer.clear()
      pendingCorners.begin(cornerRenderer.current)
      const pending = gameRef.current.pendingPlacement
      if (surface && pending) {
        drawPlacement(pendingLayer, pendingCorners, surface, pending.column, pending.row, pending.corner, true, undefined, pendingTransition.getPosition())
      }
      pendingCorners.end()
    }

    function drawCheckerboard() {
      if (!surface) return
      checkerboard.clear()
      const { cellHeight, cellWidth } = surface.metrics
      for (let row = 0; row < boardSize; row += 1) {
        for (let column = 0; column < boardSize; column += 1) {
          if (!isVsCheckerboardCell(column, row)) continue
          const { x, y } = surface.cellToScreen(column, row)
          drawVsCellOverlay(checkerboard, x, y, cellWidth, cellHeight, VS_CHECKERBOARD_CELL_COLOR)
        }
      }
    }

    function drawCoordinates() {
      if (!surface) return
      const game = gameRef.current
      // Player 1 sits above the board. Coordinates stay fixed while the axis
      // labels rotate and move to the player-facing edge.
      const facingTop = game.activePlayer === 0
      const { cellWidth, cellHeight } = surface.metrics
      const cellSize = Math.min(cellWidth, cellHeight)
      const inset = Math.min(4, Math.max(2, cellSize * 0.1))
      const fontSize = Math.min(10, Math.max(6, cellSize * 0.19))
      const placements = new Map(game.placedCells.map((cell) => [`${cell.column},${cell.row}`, cell]))

      for (const label of coordinateLabels) {
        const column = label.kind === 'column' ? label.index : facingTop ? boardSize - 1 : 0
        const row = label.kind === 'row' ? label.index : facingTop ? 0 : boardSize - 1
        const { x, y } = surface.cellToScreen(column, row)
        const upperLeft = label.kind === 'row' ? !facingTop : facingTop
        label.text.position.set(
          x + (upperLeft ? inset : cellWidth - inset),
          y + (upperLeft ? inset : cellHeight - inset),
        )
        label.text.rotation = facingTop ? Math.PI : 0
        label.text.scale.set(fontSize / COORDINATE_FONT_SIZE)

        const pending = game.pendingPlacement?.column === column && game.pendingPlacement.row === row
        const owner = placements.get(`${column},${row}`)?.lockedBy
        const backgroundColor = pending ? PENDING_CELL_COLOR : owner === undefined ? getVsBaseCellColor(column, row) : VS_PLAYERS[owner].lockedColor
        if (label.backgroundColor !== backgroundColor) {
          label.backgroundColor = backgroundColor
          label.text.style.fill = GAME_COLORS.ink
          // A fine, cell-coloured outline keeps the small labels readable even
          // when a corner marker passes underneath them.
          label.text.style.stroke = { color: backgroundColor, width: 2.5 }
        }
      }
    }

    function clearLockEffects() {
      gsap.killTweensOf(gridShakeMotion)
      app.stage.position.set(0, 0)
      for (const motion of impactMotions) gsap.killTweensOf(motion)
      impactMotions.clear()
      for (const child of lockImpactLayer.removeChildren()) child.destroy({ children: true })
      for (const wave of lockWaves) {
        gsap.killTweensOf(wave)
        wave.destroy()
      }
      lockWaves.clear()
      app.stage.filters = []
    }

    function playGridShake() {
      const config = CASCADE_LOCK_EFFECTS.gridShake
      if (!config.enabled || config.durationSeconds <= 0 || !surface) return
      gsap.killTweensOf(gridShakeMotion)
      app.stage.position.set(0, 0)
      gridShakeMotion.time = 0
      const amplitude = Math.min(surface.metrics.cellWidth, surface.metrics.cellHeight) * config.amplitudeCells
      gsap.to(gridShakeMotion, {
        duration: config.durationSeconds,
        ease: 'none',
        time: config.durationSeconds,
        onUpdate: () => {
          const fade = (1 - gridShakeMotion.time / config.durationSeconds) ** 2
          const phase = gridShakeMotion.time * config.frequencyHz * Math.PI * 2
          app.stage.position.set(Math.sin(phase) * amplitude * fade, Math.sin(phase * 1.3) * amplitude * fade * 0.6)
        },
        onComplete: () => app.stage.position.set(0, 0),
      })
    }

    function playLockRipple(lockedCellKeys: readonly string[]) {
      const config = CASCADE_LOCK_EFFECTS.ripple
      if (!config.enabled || !surface || lockedCellKeys.length === 0) return
      const { cellHeight, cellWidth, offsetX, offsetY } = surface.metrics
      const cells = lockedCellKeys.map((key) => key.split(',').map(Number))
      const center = cells.reduce((total, [column, row]) => ({
        x: total.x + offsetX + (column! + 0.5) * cellWidth,
        y: total.y + offsetY + (row! + 0.5) * cellHeight,
      }), { x: 0, y: 0 })
      const cellSize = Math.min(cellWidth, cellHeight)
      const wave = new ShockwaveFilter({
        amplitude: cellSize * config.amplitudeCells,
        brightness: config.brightness,
        center: { x: center.x / cells.length, y: center.y / cells.length },
        radius: cellSize * config.radiusCells,
        speed: cellSize * config.speedCellsPerSecond,
        wavelength: cellSize * config.wavelengthCells,
      })
      wave.resolution = 'inherit'
      lockWaves.add(wave)
      app.stage.filters = [...lockWaves]
      gsap.to(wave, {
        amplitude: 0,
        brightness: 1,
        duration: config.durationSeconds,
        ease: 'none',
        time: config.durationSeconds,
        onComplete: () => {
          lockWaves.delete(wave)
          app.stage.filters = [...lockWaves]
          wave.destroy()
        },
      })
    }

    function playLockedCellImpacts(lockedCellKeys: readonly string[]) {
      const config = CASCADE_LOCK_EFFECTS.shakeDrop
      if (!config.enabled || config.durationSeconds <= 0 || !surface) return
      const placements = new Map(gameRef.current.placedCells.map((placement) => [`${placement.column},${placement.row}`, placement]))
      const amplitude = Math.min(surface.metrics.cellWidth, surface.metrics.cellHeight) * config.amplitudeCells
      for (const key of lockedCellKeys) {
        const placement = placements.get(key)
        if (!placement) continue
        const impact = new Container()
        const body = impact.addChild(new Graphics())
        const corners = impact.addChild(new CornerLayer())
        corners.begin(cornerRenderer.current)
        drawPlacement(body, corners, surface, placement.column, placement.row, placement.corner, false, placement.lockedBy)
        corners.end()
        lockImpactLayer.addChild(impact)
        const motion = { time: 0 }
        impactMotions.add(motion)
        gsap.to(motion, {
          duration: config.durationSeconds,
          ease: 'none',
          time: config.durationSeconds,
          onUpdate: () => {
            const fade = (1 - motion.time / config.durationSeconds) ** 2
            const phase = motion.time * config.frequencyHz * Math.PI * 2
            impact.position.set(Math.sin(phase) * amplitude * fade, Math.sin(phase * 1.3) * amplitude * fade * 0.6)
          },
          onComplete: () => {
            impactMotions.delete(motion)
            impact.destroy({ children: true })
          },
        })
      }
    }

    const draw = () => {
      if (!surface) return
      const game = gameRef.current
      const confirmedMove = previousGame
        && game.history.positions !== previousGame.history.positions
        && game.history.index === previousGame.history.index + 1
        && game.placedCells.length === previousGame.placedCells.length + 1
      if (previousGame && game.history !== previousGame.history && !confirmedMove) clearLockEffects()
      pieces.clear()
      joins.clear()
      placedCorners.begin(cornerRenderer.current)
      const previewCells = getVsNextTurnPreviewCells(gameRef.current)
      for (const cell of previewCells) {
        const { x, y } = surface.cellToScreen(cell.column, cell.row)
        const { cellHeight, cellWidth } = surface.metrics
        drawVsCellOverlay(pieces, x, y, cellWidth, cellHeight, GAME_COLORS.cornerMarker, NEXT_OPPONENT_PREVIEW_ALPHA)
      }
      for (const cell of getVsTargetedCells(gameRef.current)) {
        const { x, y } = surface.cellToScreen(cell.column, cell.row)
        const { cellHeight, cellWidth } = surface.metrics
        pieces.circle(x + cellWidth / 2, y + cellHeight / 2, Math.min(cellWidth, cellHeight) * TARGET_DOT_RADIUS_RATIO).fill({ color: GAME_COLORS.cornerMarker, alpha: TARGET_DOT_ALPHA })
      }
      const selectedCellKeys = new Set(game.selectedCellKeys)
      selectionTransition.sync(game.placedCells.map((placement) => `${placement.column},${placement.row}`), selectedCellKeys)
      for (const placement of gameRef.current.placedCells) {
        const key = `${placement.column},${placement.row}`
        const selected = selectedCellKeys.has(key)
        const scale = selectionTransition.scaleFor(key)
        const showingSelection = selected || scale < 1
        if (showingSelection) {
          const { x, y } = surface.cellToScreen(placement.column, placement.row)
          const { cellWidth, cellHeight } = surface.metrics
          pieces.roundRect(x, y, cellWidth, cellHeight, getGridSquircleRadius(cellWidth, cellHeight)).fill(GAME_COLORS.cellBorder)
        }
        drawPlacement(pieces, placedCorners, surface, placement.column, placement.row, placement.corner, false, placement.lockedBy, undefined, scale, showingSelection ? getCellSelectionProgress(scale, selected) : undefined)
      }
      placedCorners.end()
      // Draw joins after all bodies so neighbouring cell borders cannot cover them.
      for (const bridge of getVsLockedShapeBridges(gameRef.current.lockedShapes, surface.metrics, VS_CELL_BORDER_SIZE)) {
        joins.rect(bridge.x, bridge.y, bridge.width, bridge.height).fill(VS_PLAYERS[bridge.player].lockedColor)
      }
      const pending = gameRef.current.pendingPlacement
      pendingTransition.sync(pending)
      drawPending()
      drawCoordinates()
      const lockedCellKeys = new Set(gameRef.current.placedCells
        .filter((placement) => placement.lockedBy !== undefined)
        .map((placement) => `${placement.column},${placement.row}`))
      const newlyLockedCellKeys = [...lockedCellKeys].filter((key) => !previousLockedCellKeys.has(key))
      if (confirmedMove && newlyLockedCellKeys.length > 0) {
        playGridShake()
        playLockRipple(newlyLockedCellKeys)
        playLockedCellImpacts(newlyLockedCellKeys)
      }
      previousLockedCellKeys = lockedCellKeys
      previousGame = game
    }
    drawRef.current = draw

    const host = new PixiCanvasHost({
      app,
      container,
      canvasClassName: 'size-full touch-none',
      init: { background: GAME_COLORS.cellBorder },
      onError: () => setStartupFailed(true),
      onDestroy: () => {
        drawRef.current = null
        detachInput?.()
        pendingTransition.destroy()
        selectionTransition.destroy()
        clearLockEffects()
        surface?.destroy()
        surface = undefined
        for (const layer of [pieces, placedCorners, joins, pendingLayer, pendingCorners, checkerboard, lockImpactLayer]) {
          if (!layer.destroyed) layer.destroy({ children: true })
        }
      },
      onReady: () => {
        const cellSize = Math.min(app.screen.width / boardSize, app.screen.height / boardSize)
        surface = new GridSurface(app, { infinite: false, columns: boardSize, rows: boardSize }, {
          width: app.screen.width,
          height: app.screen.height,
          cellSize,
          fit: 'contain',
        }, {
          cellColor: GAME_COLORS.cellFill,
          borderColor: GAME_COLORS.cellBorder,
          backgroundColor: GAME_COLORS.cellBorder,
          borderSize: VS_CELL_BORDER_SIZE,
          borderRadius: getGridSquircleRadius(cellSize),
          gap: 0,
        })
        surface.layers.underPieces.addChild(checkerboard)
        surface.layers.pieces.addChild(pieces, placedCorners, joins, pendingLayer, pendingCorners)
        surface.layers.effects.addChild(lockImpactLayer)
        // One in-cell number per row and letter per column, reused on redraw.
        for (const kind of ['row', 'column'] as const) {
          for (let index = 0; index < boardSize; index += 1) {
            const text = new Text({
              text: kind === 'column' ? String.fromCharCode(65 + index) : String(index),
              resolution: Math.max(2, app.renderer.resolution),
              style: { fontFamily: 'Pixform', fontSize: COORDINATE_FONT_SIZE, fontWeight: '700', fill: GAME_COLORS.ink },
            })
            const upperLeft = kind === 'row'
            text.anchor.set(upperLeft ? 0 : 1, upperLeft ? 0 : 1)
            text.alpha = 0.52
            text.eventMode = 'none'
            coordinateLabels.push({ kind, index, text })
            surface.layers.overlay.addChild(text)
          }
        }
        app.stage.addChild(surface.root)
        drawCheckerboard()
        const cellAt = (event: PointerEvent) => surface!.pointerToCell(event)
        const input = createVsPlacementInput(app.canvas, () => gameRef.current, cellAt,
          (column, row) => onCellTapRef.current(column, row),
          (column, row, corner) => onAimRef.current(column, row, corner))
        detachInput = attachGridInput(app.canvas, { cellAt, callbacks: input.callbacks, gestures: false })
        draw()
      },
      onResize: (pixiApp) => {
        const cellSize = Math.min(pixiApp.screen.width / boardSize, pixiApp.screen.height / boardSize)
        surface?.update({ width: pixiApp.screen.width, height: pixiApp.screen.height, cellSize, fit: 'contain' }, {
          cellColor: GAME_COLORS.cellFill,
          borderColor: GAME_COLORS.cellBorder,
          backgroundColor: GAME_COLORS.cellBorder,
          borderSize: VS_CELL_BORDER_SIZE,
          borderRadius: getGridSquircleRadius(cellSize),
          gap: 0,
        })
        drawCheckerboard()
        draw()
      },
    })

    void host.start()
    return () => host.destroy()
  }, [cornerRenderer])

  return <div className="size-full" ref={containerRef}>{startupFailed && <CanvasStartupError />}</div>
}

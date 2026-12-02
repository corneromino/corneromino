# Shared game grid

Classic (including Career, Create and Infinite), local VS, Cascade and Sandbox use this renderer. Gameplay state and rules are supplied by each mode.

## Modules

- `GridSurface.ts`: repeated empty-cell texture, drawing layers, texture ownership and frame/cleanup hooks.
- `gridGeometry.ts`: finite/infinite bounds, contain/stretch/manual sizing, cell-to-screen and screen-to-cell conversion.
- `drawCellBody.ts`: draws the cell face, border and optional outline.
- `cornerRenderer.ts`: draws corner clues independently of cell bodies and supplies the default square renderer. `drawDigitCorner.ts` provides a centered digit alternative. `CornerRendererContext` (in `useCornerRenderer.ts`) can override it for any subtree of boards.
- Each grid creates its own four Pixform digit textures after the font loads, reuses them in cell sprites, and destroys them when the grid closes. Until the textures are ready, the digit renderer uses text.
- `gridInput.ts`: canvas input registration, tap/swipe recognition, repeated horizontal steps and cancellation. Modes connect actions through callbacks.

## Configuration and coordinates

Create a `GridSurface` after the Pixi application has initialized, then attach `surface.root` to the stage. Call `update(viewport, appearance?)` on resize or camera changes. Sizes use logical screen pixels (not canvas backing-buffer pixels).

- Finite bounds specify `columns` and `rows`; `fit: 'contain'` fits square cells and centers the board. `stretch` supports existing rectangular layouts.
- Infinite bounds use `fit: 'manual'`, `cellSize`, `zoom`, `offsetX` and `offsetY`.
- Border size, radius and gap are logical pixels at the configured base `cellSize`. Zoom scales them with the tile. `gap` is the total space between neighboring cell bodies.
- Each surface owns one empty-cell texture, regenerated only when its base size, resolution or appearance changes. Panning and zooming reuse it.
- Hit testing uses `pointerToCell`; finite-grid callers use `contains` to reject margins.

## Custom drawings and effects

Provide a `CornerRenderer` as `<CornerRendererContext.Provider value={myRenderer}>` around the board or app. It receives the logical `corner`, grid `column` and `row`, and `bounds` in the Pixi target's coordinates. The renderer owns placement: a centered symbol uses `bounds.x + bounds.width / 2`, `bounds.y + bounds.height / 2` even while an optional `animatedPosition` is moving between corners. For digit clues the mapping is top-right = 1, bottom-right = 2, bottom-left = 3, top-left = 4.

Append paths to `graphics` without clearing it. For Pixi `Text` or `Sprite`, call `getObjectLayer()` and update or add children there. The layer uses the same coordinate system as `graphics`; the board reuses it across redraws and destroys it and its children when the clue is removed or the renderer changes. `color` and `alpha` reflect the current mode, selection and preview. `size` and padding describe the default square; an override can ignore them.

Both layer sets provide `underPieces`, `pieces`, `effects`, and `overlay`, in that order:

- `surface.layers`: viewport-pixel coordinates, for the existing mode renderers and screen-sized effects. Use `cellToScreen` or `metrics` to position content.
- `surface.worldLayers`: cell coordinates (one unit = one cell), with automatic pan/zoom/fit transforms. Suitable for new custom world content.

```ts
const highlight = new Graphics()
  .rect(column, row, 1, 1)
  .stroke({ color: 0xffffff, width: 0.05 })
surface.worldLayers.overlay.addChild(highlight)

const stop = surface.onFrame((deltaMs) => {
  // Update mode-specific effects on the application's existing ticker.
})
surface.onDispose(() => {
  // Kill custom tweens or destroy custom filters here.
})
```

These are ordinary Pixi containers: modes can add Graphics, sprites, text, filters and their own nested containers. Selection handles, focus outlines, landing previews and lock effects are mode-owned. Temporary tile sprites can animate individual background cells over the tiled grid.

`surface.destroy()` runs registered cleanups, removes its containers and releases its generated texture. It does not destroy the mode's Pixi application. Effects should target a separate container from camera transforms.

## Input callbacks

```ts
const detach = attachGridInput(app.canvas, {
  cellAt: (event) => surface.pointerToCell(event),
  enabled: () => !paused,
  threshold: 36,
  horizontalSteps: true,
  callbacks: {
    onCellTap: ({ column, row }) => selectCell(column, row),
    onSwipeLeft: ({ steps }) => movePiece(-steps),
    onSwipeRight: ({ steps }) => movePiece(steps),
    onSwipeDown: () => dropPiece(),
  },
})
surface.onDispose(detach)
```

Swipe callbacks receive normalized cell coordinates, the original pointer event, and a step count. Multitouch, cancelled gestures and completed drags do not also produce taps. `gestures: false` delegates gesture ownership to raw pointer callbacks; Sandbox uses this for selection handles, move previews, panning and pinch zoom. This avoids competing gesture recognizers for the same pointer.

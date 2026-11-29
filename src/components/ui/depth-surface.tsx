import { forwardRef, type ComponentPropsWithoutRef, type CSSProperties, type ElementType } from 'react'
import { cn } from 'cn'

type CssLength = number | string

interface DepthAppearanceProps {
  /** Surface background color. */
  color?: string
  /** Height of the darker lower band. */
  depth?: CssLength
  /** Equal face padding above and below content; bottom padding begins above the depth band. */
  yPadding?: CssLength
  /** Color mixed into the lower band. */
  shadeColor?: string
  /** Percentage of shadeColor in the lower band. */
  shadeStrength?: number
  /** Exact lower-band color. Takes precedence over the derived shade. */
  shadowColor?: string
  /** Face color while a DepthButton is pressed. */
  activeColor?: string
  /** Face color while a DepthButton is hovered. */
  hoverColor?: string
  borderColor?: string
  borderWidth?: CssLength
  radius?: CssLength
  outlineColor?: string
  outlineWidth?: CssLength
}

type DepthVariables = CSSProperties & Record<`--depth-${string}`, string>

export const DEPTH_BUTTON_COLORS = {
  blue: { color: '#73a9ee' },
  green: { color: '#8acb7a' },
  red: { color: '#e4555c' },
} as const

/** Legacy depth band used explicitly by controls with the paper face color. */
export const PAPER_DEPTH_SHADOW_COLOR = '#b95c2e'

function depthStyle({
  color = 'var(--paper)',
  depth = '6px',
  yPadding,
  shadeColor = 'var(--outline-color)',
  shadeStrength = 35,
  borderColor = 'var(--outline-color)',
  borderWidth = 'var(--outline-width)',
  radius = 'var(--ios-radius)',
  outlineColor = 'rgb(21 16 14 / 8%)',
  outlineWidth = '1px',
  shadowColor,
  activeColor = `color-mix(in srgb, ${color} 90%, #000000)`,
  hoverColor = `color-mix(in srgb, ${color} 82%, #ffffff)`,
  style,
}: DepthAppearanceProps & { style?: CSSProperties }): DepthVariables {
  const yPaddingValue = yPadding === undefined ? undefined : typeof yPadding === 'number' ? `${yPadding}px` : yPadding
  return {
    '--depth-color': color,
    '--depth-size': typeof depth === 'number' ? `${depth}px` : depth,
    ...(yPaddingValue === undefined ? {} : {
      '--depth-y-padding': yPaddingValue,
      paddingBottom: `calc(${yPaddingValue} + var(--depth-size))`,
      paddingTop: yPaddingValue,
    }),
    '--depth-shadow-color': shadowColor ?? `color-mix(in srgb, ${color} ${100 - shadeStrength}%, ${shadeColor})`,
    '--depth-active-color': activeColor,
    '--depth-hover-color': hoverColor,
    '--depth-border-color': borderColor,
    '--depth-border-width': typeof borderWidth === 'number' ? `${borderWidth}px` : borderWidth,
    '--depth-radius': typeof radius === 'number' ? `${radius}px` : radius,
    '--depth-outline-color': outlineColor,
    '--depth-outline-width': typeof outlineWidth === 'number' ? `${outlineWidth}px` : outlineWidth,
    borderColor: 'var(--depth-border-color)',
    borderRadius: 'var(--depth-radius)',
    borderStyle: 'solid',
    borderWidth: 'var(--depth-border-width)',
    ...style,
  }
}

// The element is the full-height back layer; its isolated pseudo-element is the
// shorter face. Its radius follows the inside of the border, so the two
// squircles meet at the top without exposing the back layer. Negative z-index
// keeps arbitrary children above the face without an extra content wrapper.
const depthSurfaceClass = 'relative isolate inline-flex items-center justify-center overflow-hidden pb-[var(--depth-size)] bg-[var(--depth-shadow-color)] rounded-[var(--depth-radius)] [corner-shape:superellipse(1.5)] shadow-[0_0_0_var(--depth-outline-width)_var(--depth-outline-color)] before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:bottom-[var(--depth-size)] before:-z-10 before:rounded-[max(0px,calc(var(--depth-radius)-var(--depth-border-width)))] before:[corner-shape:superellipse(1.5)] before:bg-[var(--depth-color)] before:content-[""]'

export interface DepthSurfaceProps extends ComponentPropsWithoutRef<'div'>, DepthAppearanceProps {
  as?: ElementType
}

/** A non-interactive surface with an outlined, layered depth treatment. */
export const DepthSurface = forwardRef<HTMLElement, DepthSurfaceProps>(function DepthSurface(
  { as: Component = 'div', activeColor, borderColor, borderWidth, className, color, depth, hoverColor, outlineColor, outlineWidth, radius, shadeColor, shadeStrength, shadowColor, style, yPadding, ...props },
  ref,
) {
  return (
    <Component
      {...props}
      className={cn(depthSurfaceClass, className)}
      ref={ref}
      style={depthStyle({ activeColor, borderColor, borderWidth, color, depth, hoverColor, outlineColor, outlineWidth, radius, shadeColor, shadeStrength, shadowColor, style, yPadding })}
    />
  )
})

export interface DepthButtonProps extends ComponentPropsWithoutRef<'button'>, DepthAppearanceProps {}

/** A native button with the app's outlined, layered depth treatment and press motion. */
export const DepthButton = forwardRef<HTMLButtonElement, DepthButtonProps>(function DepthButton(
  { activeColor, borderColor = '#713324', borderWidth, children, className, color = 'var(--paper)', depth, hoverColor, outlineColor, outlineWidth, radius, shadeColor, shadeStrength, shadowColor, style, type = 'button', yPadding, ...props },
  ref,
) {
  return (
    <button
      {...props}
      className={cn(depthSurfaceClass, 'shrink-0 gap-2 text-[15px] font-medium whitespace-nowrap outline-none cursor-pointer touch-manipulation select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-[var(--outline-color)] focus-visible:outline-offset-2 before:transition-[bottom,background-color] before:duration-[80ms] hover:before:bg-[var(--depth-hover-color)] active:before:bg-[var(--depth-active-color)] active:before:bottom-[min(1px,var(--depth-size))] active:[&>.depth-button-content]:translate-y-[calc((var(--depth-size)_-_min(1px,var(--depth-size)))_/_2)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4', className)}
      ref={ref}
      style={depthStyle({ activeColor, borderColor, borderWidth, color, depth, hoverColor, outlineColor, outlineWidth, radius, shadeColor, shadeStrength, shadowColor, style, yPadding })}
      type={type}
    >
      <span className="depth-button-content inline-flex min-w-0 items-center justify-center gap-[inherit] transition-transform duration-[80ms]">{children}</span>
    </button>
  )
})

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { drawSquareCorner } from '@/rendering/grid/cornerRenderer'
import { drawDigitCorner } from '@/rendering/grid/drawDigitCorner'
import { CornerRendererContext } from '@/rendering/grid/useCornerRenderer'

export type CornerAppearance = 'corner' | 'digit'
export const CORNER_APPEARANCE_STORAGE_KEY = 'game:corner-appearance'

function initialAppearance(): CornerAppearance {
  try {
    return localStorage.getItem(CORNER_APPEARANCE_STORAGE_KEY) === 'digit' ? 'digit' : 'corner'
  } catch {
    return 'corner'
  }
}

const AppearanceContext = createContext<{
  appearance: CornerAppearance
  setAppearance: (appearance: CornerAppearance) => void
}>({ appearance: 'corner', setAppearance: () => undefined })

export function CornerAppearanceProvider({ children }: { children: ReactNode }) {
  const [appearance, setCurrentAppearance] = useState<CornerAppearance>(initialAppearance)
  const setAppearance = useCallback((next: CornerAppearance) => {
    setCurrentAppearance(next)
    try {
      localStorage.setItem(CORNER_APPEARANCE_STORAGE_KEY, next)
    } catch { /* The in-session preference still applies. */ }
  }, [])

  return (
    <AppearanceContext.Provider value={{ appearance, setAppearance }}>
      <CornerRendererContext.Provider value={appearance === 'corner' ? drawSquareCorner : drawDigitCorner}>
        {children}
      </CornerRendererContext.Provider>
    </AppearanceContext.Provider>
  )
}

export function useCornerAppearance() {
  return useContext(AppearanceContext)
}

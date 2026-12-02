import { useState } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AppNavigationButton } from '@/components/ui/app-navigation-button'
import { Button } from '@/components/ui/button'
import { DEPTH_BUTTON_COLORS, DepthButton, PAPER_DEPTH_SHADOW_COLOR } from '@/components/ui/depth-surface'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { TetrominoBackground } from '@/features/main-menu/TetrominoBackground'
import { GameGridCanvas } from '@/features/play/GameGridCanvas'
import type { GameConfig, PlacedTetromino } from '@/game/gameConfig'
import { generateTetrominoPlacementsV2 } from '@/game/placementV2'
import { resetCareerProgress } from '@/lib/db'
import { useCornerAppearance } from './CornerAppearanceProvider'

const APPEARANCE_PREVIEW_CONFIG: GameConfig = {
  columns: 7, rows: 7, tetrominoCount: 5, spread: 0, lockingMode: 'auto', navigationEnabled: false,
}
const EMPTY_MARKERS = new Map()
const EMPTY_SELECTION = new Set<string>()
const NO_LOCKED_GROUPS: readonly never[] = []
const ignoreToggle = () => undefined

export function Settings() {
  const { i18n, t } = useTranslation()
  const language = i18n.resolvedLanguage
  const currentLanguage = language === 'fr' ? t('settings.french') : t('settings.english')
  const [isResettingProgress, setIsResettingProgress] = useState(false)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [progressionOpen, setProgressionOpen] = useState(false)
  const [previewPieces, setPreviewPieces] = useState<PlacedTetromino[] | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState(false)
  const { appearance, setAppearance } = useCornerAppearance()

  async function generatePreview() {
    setPreviewLoading(true)
    setPreviewError(false)
    try {
      setPreviewPieces(await generateTetrominoPlacementsV2(APPEARANCE_PREVIEW_CONFIG, { yieldEvery: 250 }))
    } catch {
      setPreviewError(true)
    } finally {
      setPreviewLoading(false)
    }
  }

  function toggleAppearance() {
    if (!appearanceOpen && !previewPieces && !previewLoading && !previewError) void generatePreview()
    setAppearanceOpen(!appearanceOpen)
  }

  async function handleResetCareerProgress() {
    setIsResettingProgress(true)
    try {
      await resetCareerProgress()
    } finally {
      setIsResettingProgress(false)
    }
  }

  return (
    <main className="poster-page app-page relative flex flex-col overflow-hidden px-5 py-5 text-[var(--canvas-foreground)]">
      <TetrominoBackground />
      <header className="relative z-10 mx-auto flex w-full max-w-[550px] shrink-0 items-start justify-between gap-3 pb-10">
        <div>
          <p className="poster-kicker text-[11px] text-[var(--muted-text-color)]">{t('mainMenu.title')}</p>
          <h1 className="poster-title mt-2 text-[40px] leading-none">{t('common.settings')}</h1>
        </div>
        <AppNavigationButton aria-label={t('common.backToMainMenu')} className="size-[42px] shrink-0 text-[var(--canvas-foreground)]" size="icon" title={t('common.backToMainMenu')} to="/"><ArrowLeft aria-hidden="true" /></AppNavigationButton>
      </header>
      <section aria-label={t('common.settings')} className="relative z-10 mx-auto flex min-h-0 w-full max-w-[550px] flex-1 items-start justify-center overflow-y-auto overscroll-y-contain px-1 pb-1">
          <div className="w-full max-w-[430px]">
          <div className="flex h-[62px] items-center justify-between gap-3">
            <p className="poster-kicker text-[16px] text-[var(--canvas-foreground)]" id="language-label">{t('settings.language')}</p>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button aria-labelledby="language-label language-current" className="h-[48px] shrink-0 px-4 text-[12px] font-black tracking-[0.1em] text-[var(--canvas-foreground)] uppercase" type="button">
                  <span className="-translate-y-1 inline-flex items-center gap-2">
                    <span id="language-current">{currentLanguage}</span><ChevronDown aria-hidden="true" className="dropdown-menu-chevron" />
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup onValueChange={(value) => void i18n.changeLanguage(value)} value={language === 'fr' ? 'fr' : 'en'}>
                  <DropdownMenuRadioItem value="en">{t('settings.english')}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="fr">{t('settings.french')}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <section>
            <h2>
              <DepthButton aria-controls="settings-appearance" aria-expanded={appearanceOpen} className="min-h-[62px] w-full px-4 text-left [&>.depth-button-content]:w-full [&>.depth-button-content]:justify-between" onClick={toggleAppearance} shadowColor={PAPER_DEPTH_SHADOW_COLOR} type="button">
                <span className="poster-kicker text-[16px] font-black text-[var(--canvas-foreground)]">{t('settings.appearance')}</span>
                <ChevronDown aria-hidden="true" strokeWidth={3.5} className={`transition-transform ${appearanceOpen ? 'rotate-180' : ''}`} />
              </DepthButton>
            </h2>
            <div hidden={!appearanceOpen} id="settings-appearance">
              <div className="py-4">
                <div aria-label={t('settings.cornerAppearance')} className="mb-4 flex gap-3 overflow-x-auto overscroll-x-contain px-1 pb-1" role="group">
                  <DepthButton aria-pressed={appearance === 'corner'} className="px-5 text-[14px] font-black uppercase" color={appearance === 'corner' ? 'color-mix(in srgb, var(--paper) 75%, var(--outline-color))' : undefined} onClick={() => setAppearance('corner')} yPadding={10}>
                    {t('settings.corner')}
                  </DepthButton>
                  <DepthButton aria-pressed={appearance === 'digit'} className="px-5 text-[14px] font-black uppercase" color={appearance === 'digit' ? 'color-mix(in srgb, var(--paper) 75%, var(--outline-color))' : undefined} onClick={() => setAppearance('digit')} yPadding={10}>
                    {t('settings.digit')}
                  </DepthButton>
                </div>
                {previewPieces && appearanceOpen && (
                  <div aria-label={t('settings.appearancePreview')} className="aspect-square w-full border-0 bg-[#773526]" role="img">
                    <GameGridCanvas
                      config={APPEARANCE_PREVIEW_CONFIG}
                      interactive={false}
                      lockedCellGroups={NO_LOCKED_GROUPS}
                      markers={EMPTY_MARKERS}
                      onToggle={ignoreToggle}
                      pieces={previewPieces}
                      selectedCellKeys={EMPTY_SELECTION}
                      selectedLockedGroupId={null}
                      showCellIds={false}
                    />
                  </div>
                )}
                {previewLoading && <p role="status">{t('settings.previewLoading')}</p>}
                {previewError && <div role="alert"><p>{t('settings.previewError')}</p><Button onClick={() => void generatePreview()} type="button">{t('settings.previewRetry')}</Button></div>}
              </div>
            </div>
          </section>
          <section className="mt-4">
            <h2>
              <DepthButton aria-controls="settings-progression" aria-expanded={progressionOpen} className="min-h-[62px] w-full px-4 text-left [&>.depth-button-content]:w-full [&>.depth-button-content]:justify-between" onClick={() => setProgressionOpen((open) => !open)} shadowColor={PAPER_DEPTH_SHADOW_COLOR} type="button">
                <span className="poster-kicker text-[16px] font-black text-[var(--canvas-foreground)]">{t('settings.progression')}</span>
                <ChevronDown aria-hidden="true" strokeWidth={3.5} className={`transition-transform ${progressionOpen ? 'rotate-180' : ''}`} />
              </DepthButton>
            </h2>
            <div hidden={!progressionOpen} id="settings-progression" className="py-4">
              <DepthButton {...DEPTH_BUTTON_COLORS.red} className="w-full text-[15px] font-black tracking-[0.1em] text-[var(--canvas-foreground)] uppercase" disabled={isResettingProgress} onClick={() => void handleResetCareerProgress()} yPadding={12}>
                {t('settings.resetCareerProgress')}
              </DepthButton>
            </div>
          </section>
        </div>
      </section>
    </main>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Maximize, Pause } from 'lucide-react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { createTutorialDriver } from '@/components/tutorial/createTutorialDriver'
import { createRandomSeed, createSeededRandom } from '@/game/random'
import { generateBonusRequirements, getBonusPercentage, hasDuplicateBonusRequirements } from '@/game/bonus'
import { getPerfectionPercentage, type GameCompletionResult } from '@/game/completionProgress'
import { GAME_CONFIGS, isGameMode, type ClassicGameMode, type GameConfig } from '@/game/gameConfig'
import { clearGameSelection, completeCareerLevel, loadCareerLevelGeneration, loadCareerProgression, loadClassicGameDefinition, saveCareerLevelGeneration, saveClassicGameDefinition, type CareerLevelGeneration, type ClassicGameDefinition } from '@/lib/db'
import { generateTetrominoPlacementsV2 } from '@/game/placementV2'
import { generateCareerInfinitePieces } from './careerInfiniteGeneration'
import { createCareerGameDataForCopy } from './careerGameData'
import type { LockedCellGroup } from '@/game/gameConfig'
import { EMPTY_CAREER_LEVEL_GENERATION, extendCareerLevelGeneration, getCareerGameId, getCareerLevel, getCareerLevelDataAtIndex, getCareerLevelGameMode, getCareerLevelPath, getDefaultCareerLevelData, getNextCareerLevel, isClassicGameDefinitionCareerData, type CareerLevelData, type ResolvedCareerLevel } from './careerLevels'
import { GameGrid } from './GameGrid'
import { ClassicShapesDialog } from './ClassicShapesDialog'
import { BonusDialog } from './BonusDialog'
import { CareerStarIcon } from '@/components/CareerStars'
import { getCareerTutorialTargetId, type CareerTutorialAction, type CareerTutorialStep } from './careerTutorial'
import { cn } from '@/lib/utils'
import { TetrominoBackground } from '../main-menu/TetrominoBackground'
import { createOutsideBoardTap } from './outsideBoardTap'

function formatElapsedTime(elapsedSeconds: number) {
  const minutes = Math.floor(elapsedSeconds / 60).toString().padStart(2, '0')
  const seconds = (elapsedSeconds % 60).toString().padStart(2, '0')
  return `${minutes}:${seconds}`
}

const EMPTY_CAREER_TUTORIAL_STEPS: readonly CareerTutorialStep[] = []
const ATTEMPT_MOVE_COLOR = '#5fc47a'
const ATTEMPT_UNLOCK_COLOR = '#e4555c'

interface AttemptProgressBarProps {
  ariaLabel: string
  moveCount: number
  requiredLockCount: number
  unlockCount: number
}

function AttemptProgressBar({ ariaLabel, moveCount, requiredLockCount, unlockCount }: AttemptProgressBarProps) {
  const total = Math.max(1, requiredLockCount + unlockCount * 2, moveCount + unlockCount)
  const moveWidth = Math.min(100, moveCount / total * 100)
  const unlockWidth = Math.min(100 - moveWidth, unlockCount / total * 100)
  const progressBarsMeet = moveWidth + unlockWidth >= 100
  return (
    <div
      aria-label={ariaLabel}
      className="relative h-5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--outline-color)] border-3 border-(--outline-color)"
      role="img"
    >
      <span
        className={cn('absolute inset-y-0 left-0 transition-[width] duration-150', !progressBarsMeet && 'rounded-full')}
        style={{ backgroundColor: ATTEMPT_MOVE_COLOR, width: `${moveWidth}%` }}
      />
      <span
        className={cn('absolute inset-y-0 right-0 transition-[width] duration-150', !progressBarsMeet && 'rounded-full')}
        style={{ backgroundColor: ATTEMPT_UNLOCK_COLOR, width: `${unlockWidth}%` }}
      />
    </div>
  )
}

interface GameSessionProps {
  careerGeneration?: CareerLevelGeneration
  careerLevel?: ResolvedCareerLevel
  gameMode: ClassicGameMode
  onInfiniteRepeatCompleted?: (infiniteRepeat: NonNullable<ResolvedCareerLevel['infiniteRepeat']>) => void
  requestedSeed: string | null
}

function getTutorialDataIndex(data: CareerLevelData | undefined, dataIndex: number | undefined) {
  if (!data || dataIndex === undefined) return null
  return getCareerLevelDataAtIndex(data, dataIndex) === null ? null : dataIndex
}

function GameSession(props: GameSessionProps) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const [generatedSeed] = useState(createRandomSeed)
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [moveCount, setMoveCount] = useState(0)
  const [unlockCount, setUnlockCount] = useState(0)
  const [gameDefinition, setGameDefinition] = useState<ClassicGameDefinition | null>(null)
  const [pauseOpen, setPauseOpen] = useState(false)
  const [hudHidden, setHudHidden] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const boardHitTestRef = useRef<((point: { clientX: number; clientY: number }) => boolean | null) | null>(null)
  const suppressOutsideTapClickRef = useRef(false)
  const [outsideBoardTap] = useState(() => createOutsideBoardTap(() => {
    // A touch click can be retargeted to a HUD button revealed by pointerup.
    suppressOutsideTapClickRef.current = true
    setHudHidden((hidden) => !hidden)
  }, (point) => boardHitTestRef.current?.(point) ?? null))
  const [bonusOpen, setBonusOpen] = useState(false)
  const [shapesOpen, setShapesOpen] = useState(false)
  const [careerLevel, setCareerLevel] = useState(props.careerLevel)
  const careerTutorial = careerLevel?.tutorial
  const tutorialSteps = careerTutorial?.steps ?? EMPTY_CAREER_TUTORIAL_STEPS
  const [tutorialDataIndex, setTutorialDataIndex] = useState(() => getTutorialDataIndex(careerLevel?.data, tutorialSteps[0]?.dataIndex) ?? 0)
  const activeCareerData = careerLevel
    ? getCareerLevelDataAtIndex(careerLevel.data, tutorialDataIndex) ?? getDefaultCareerLevelData(careerLevel.data)
    : undefined
  const gameConfig = useMemo(() => {
    if (!gameDefinition || careerTutorial?.autoVerification === undefined) return gameDefinition?.config
    return { ...gameDefinition.config, finalVerificationMode: careerTutorial.autoVerification ? 'auto' as const : 'manual' as const }
  }, [careerTutorial?.autoVerification, gameDefinition])
  const [tutorialSelectionReady, setTutorialSelectionReady] = useState(() => careerTutorial === undefined)
  const [tutorialGridReady, setTutorialGridReady] = useState(() => careerTutorial === undefined)
  const [tutorialOpen, setTutorialOpen] = useState(() => tutorialSteps.length > 0)
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0)
  const [tutorialSuspended, setTutorialSuspended] = useState(false)
  const [careerBoardCompleted, setCareerBoardCompleted] = useState(false)
  const [careerRestartVersion, setCareerRestartVersion] = useState(0)
  const [tutorialBoardRevision, setTutorialBoardRevision] = useState(0)
  const tutorialRef = useRef<ReturnType<typeof createTutorialDriver> | null>(null)
  const tutorialStepIndexRef = useRef(0)
  const activeGameMode = careerLevel ? getCareerLevelGameMode(careerLevel, tutorialDataIndex) : props.gameMode
  const seed = careerLevel ? getCareerGameId(careerLevel) : props.requestedSeed || generatedSeed
  const modeConfig = GAME_CONFIGS[activeGameMode]
  const generatedCareerBoard = activeCareerData !== undefined && !isClassicGameDefinitionCareerData(activeCareerData)
  const gameTitle = careerLevel ? t('career.level', { number: careerLevel.number }) : gameDefinition?.source === 'custom' && gameDefinition.customName ? gameDefinition.customName : t(modeConfig.title)
  const requiredLockCount = gameDefinition?.config.tetrominoCount ?? modeConfig.tetrominoCount
  const bonus = careerLevel?.bonus ?? gameDefinition?.bonus ?? []
  const attemptAriaLabel = `${t('classic.moves', { count: moveCount })} / ${t('classic.unlocks', { count: unlockCount })}`
  const activeTutorialStep = tutorialOpen ? tutorialSteps[tutorialStepIndex] : undefined
  const tutorialBoardInteractive = activeTutorialStep?.boardInteractive !== false
  const tutorialShowsUI = activeTutorialStep?.showUI !== false
  const hideHud = hudHidden || !tutorialShowsUI
  const tutorialHighlightAreas = tutorialSteps.flatMap((step, index) => step.area === 'board'
    ? [{
        height: step.board?.rows ?? gameDefinition?.config.rows ?? modeConfig.rows,
        id: getCareerTutorialTargetId(step.area, index),
        left: step.board?.x ?? 0,
        top: step.board?.y ?? 0,
        width: step.board?.columns ?? gameDefinition?.config.columns ?? modeConfig.columns,
      }]
    : [])
  const tutorialControlIds = careerTutorial ? {
    clear: getCareerTutorialTargetId('clear'),
    lock: getCareerTutorialTargetId('lock'),
    notes: getCareerTutorialTargetId('notes'),
    reset: getCareerTutorialTargetId('reset'),
    unlock: getCareerTutorialTargetId('unlock'),
    verify: getCareerTutorialTargetId('verify'),
  } : undefined

  const canToggleHudFromPointer = (event: ReactPointerEvent<HTMLElement>) => {
    if (!gameDefinition || tutorialOpen || pauseOpen || bonusOpen || shapesOpen || event.button !== 0) return false
    const target = event.target
    return target instanceof Element && event.currentTarget.contains(target)
      && !target.closest('button, a, input, select, textarea, [role="button"], [role="dialog"], [contenteditable="true"]')
  }

  useEffect(() => {
    if (!hudHidden || tutorialOpen || pauseOpen || bonusOpen || shapesOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"][data-state="open"]')) setHudHidden(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [hudHidden, tutorialOpen, pauseOpen, bonusOpen, shapesOpen])

  function setActiveTutorialStepIndex(index: number) {
    const nextDataIndex = getTutorialDataIndex(careerLevel?.data, tutorialSteps[index]?.dataIndex)
    const dataChanged = nextDataIndex !== null && nextDataIndex !== tutorialDataIndex
    if (dataChanged) {
      setTutorialDataIndex(nextDataIndex)
      setTutorialBoardRevision((revision) => revision + 1)
      setTutorialGridReady(false)
      setCareerBoardCompleted(false)
      setGameDefinition(null)
    }
    tutorialStepIndexRef.current = index
    setTutorialStepIndex(index)
    return dataChanged
  }

  const handleTutorialGridEntranceComplete = useCallback(() => setTutorialGridReady(true), [])

  function advanceTutorial(action: CareerTutorialAction) {
    const step = tutorialSteps[tutorialStepIndex]
    if (!tutorialOpen || !step?.advanceOn?.includes(action)) return

    const nextStepIndex = tutorialStepIndex + 1
    if (nextStepIndex >= tutorialSteps.length) {
      tutorialRef.current?.destroy()
      tutorialRef.current = null
      setTutorialOpen(false)
      return
    }

    // Render the next step's UI before Driver resolves its next target.
    const dataChanged = setActiveTutorialStepIndex(nextStepIndex)
    if (tutorialSuspended) {
      setTutorialSuspended(false)
      return
    }
    if (!dataChanged) requestAnimationFrame(() => tutorialRef.current?.moveTo(nextStepIndex))
  }

  function suspendTutorialForRestart() {
    const step = tutorialSteps[tutorialStepIndex]
    if (!tutorialOpen || (!step?.advanceOn?.includes('reset') && step?.area !== 'reset')) return
    tutorialRef.current?.destroy()
    tutorialRef.current = null
    setTutorialSuspended(true)
  }

  function handleRestartDialogOpenChange(open: boolean) {
    if (!open && tutorialSuspended) setTutorialSuspended(false)
  }

  function handleTutorialRestarted() {
    const step = tutorialSteps[tutorialStepIndex]
    if (step?.advanceOn?.includes('reset')) {
      advanceTutorial('reset')
    } else if (tutorialSuspended) {
      setTutorialSuspended(false)
    }
  }

  function nextGame() {
    if (careerLevel) {
      const nextLevel = getNextCareerLevel(careerLevel, props.careerGeneration)
      navigate(nextLevel ? getCareerLevelPath(nextLevel) : '/')
      return
    }
    navigate(`/play?mode=${activeGameMode}&seed=${encodeURIComponent(createRandomSeed())}`)
  }

  function getCompletionResult(lockedGroups: readonly LockedCellGroup[], completedUnlockCount: number): GameCompletionResult {
    const cantominoCount = gameDefinition?.pieces.length ?? 0
    const bonus = careerLevel?.bonus ?? gameDefinition?.bonus
    return {
      bonusPercentage: getBonusPercentage(bonus, lockedGroups),
      perfectionPercentage: getPerfectionPercentage(cantominoCount, completedUnlockCount),
    }
  }

  function handleCareerGameCompleted(result: GameCompletionResult | undefined) {
    if (!careerLevel || !result) return
    setCareerBoardCompleted(true)
    void completeCareerLevel(careerLevel.id, result)
    if (careerLevel.infiniteRepeat?.isTail) props.onInfiniteRepeatCompleted?.(careerLevel.infiniteRepeat)
    advanceTutorial('complete')
  }

  function regenerateCareerBoard() {
    if (careerLevel) setCareerLevel(getCareerLevel(careerLevel.id) ?? careerLevel)
    setCareerRestartVersion((version) => version + 1)
  }

  useEffect(() => {
    if (!props.requestedSeed && !careerLevel) {
      void clearGameSelection(activeGameMode, generatedSeed)
      navigate(`/play?mode=${activeGameMode}&seed=${encodeURIComponent(generatedSeed)}`, { replace: true, state: location.state })
    }
  }, [activeGameMode, careerLevel, generatedSeed, location.state, navigate, props.requestedSeed])

  useEffect(() => {
    if (!careerTutorial) {
      setTutorialSelectionReady(true)
      return
    }

    let active = true
    setTutorialSelectionReady(false)
    void (async () => {
      try {
        await clearGameSelection(activeGameMode, seed)
      } catch {
        // GameGrid still starts from a fresh in-memory selection below.
      } finally {
        if (active) setTutorialSelectionReady(true)
      }
    })()
    return () => {
      active = false
    }
  }, [activeGameMode, careerTutorial, seed])

  useEffect(() => {
    let active = true
    setGenerationError(null)
    setElapsedSeconds(0)
    setMoveCount(0)
    setUnlockCount(0)
    setGameDefinition(null)

    const resolveDefinition = async () => {
      if (careerLevel) {
        const data = activeCareerData ?? getDefaultCareerLevelData(careerLevel.data)
        if (isClassicGameDefinitionCareerData(data)) {
          return { ...data, seed }
        }

        const [careerProgression, savedDefinition] = await Promise.all([
          loadCareerProgression(),
          loadClassicGameDefinition(activeGameMode, seed),
        ])
        const completed = careerProgression.some((progression) => progression.seed === careerLevel.id)
        if (active) setCareerBoardCompleted(completed)
        if (savedDefinition && (completed || careerRestartVersion === 0)) return savedDefinition

        if (savedDefinition) await clearGameSelection(activeGameMode, seed)
        const generationSeed = createRandomSeed()
        const config = data
        const pieces = careerLevel.generationPolicy === 'career-infinite'
          ? await generateCareerInfinitePieces(config, `${seed}:${generationSeed}`)
          : await generateTetrominoPlacementsV2(config, {
              random: createSeededRandom(`${seed}:${generationSeed}`),
              yieldEvery: 250,
            })
        const definition = {
          bonus: generateBonusRequirements(pieces, config, createSeededRandom(`${seed}:${generationSeed}:bonus`)),
          config: { ...config },
          gameMode: activeGameMode,
          pieces,
          seed,
          version: 1,
        } satisfies ClassicGameDefinition
        await saveClassicGameDefinition(definition)
        return definition
      }

      return loadClassicGameDefinition(activeGameMode, seed).catch(() => null)
    }
    void resolveDefinition()
      .then(async (savedDefinition) => {
        if (savedDefinition) {
          if (careerLevel || (savedDefinition.bonus !== undefined && !hasDuplicateBonusRequirements(savedDefinition.bonus))) return savedDefinition
          const definitionWithBonus = {
            ...savedDefinition,
            bonus: generateBonusRequirements(
              savedDefinition.pieces,
              savedDefinition.config,
              createSeededRandom(`${savedDefinition.gameMode}:${savedDefinition.seed}:bonus`),
            ),
          }
          await saveClassicGameDefinition(definitionWithBonus)
          return definitionWithBonus
        }
        const pieces = await generateTetrominoPlacementsV2(modeConfig, {
          random: createSeededRandom(`${activeGameMode}:${seed}`),
          yieldEvery: 250,
        })
        return {
          config: { ...modeConfig },
          bonus: generateBonusRequirements(pieces, modeConfig as GameConfig, createSeededRandom(`${activeGameMode}:${seed}:bonus`)),
          gameMode: activeGameMode,
          pieces,
          seed,
          version: 1,
        } satisfies ClassicGameDefinition
      })
      .then((definition) => {
        if (active) setGameDefinition(definition)
      })
      .catch((error: unknown) => {
        if (active) {
          setGenerationError(error instanceof Error ? error.message : 'Could not generate this game.')
        }
      })

    return () => {
      active = false
    }
  }, [activeCareerData, activeGameMode, careerLevel, careerRestartVersion, modeConfig, seed])

  useEffect(() => {
    if (!gameDefinition || !tutorialGridReady || !tutorialSelectionReady || !tutorialOpen || tutorialSuspended || tutorialSteps.length === 0) return
    const tutorial = createTutorialDriver(tutorialSteps.map((step, index) => ({
      element: `#${getCareerTutorialTargetId(step.area, index)}`,
      nextLocked: step.advanceOn !== undefined && step.advanceOn.length > 0,
      onHighlightStarted: () => setActiveTutorialStepIndex(index),
      popover: { description: t(step.content), side: 'bottom' },
    })), {
      labels: {
        close: t('common.close'),
        next: t('common.next'),
        previous: t('common.previous'),
      },
      onClose: () => setTutorialOpen(false),
    })
    tutorialRef.current = tutorial
    tutorial.drive(tutorialStepIndexRef.current)
    return () => {
      if (tutorialRef.current === tutorial) tutorialRef.current = null
      tutorial.destroy()
    }
  }, [gameDefinition, t, tutorialGridReady, tutorialOpen, tutorialSelectionReady, tutorialSteps, tutorialSuspended])

  return (
    <main ref={mainRef} tabIndex={-1} className="poster-page app-page relative flex flex-col overflow-hidden py-5 text-[var(--canvas-foreground)]"
      onPointerDownCapture={(event) => {
        suppressOutsideTapClickRef.current = false
        outsideBoardTap.down(event, canToggleHudFromPointer(event))
      }}
      onPointerMoveCapture={(event) => outsideBoardTap.move(event)}
      onPointerUpCapture={(event) => outsideBoardTap.up(event, canToggleHudFromPointer(event))}
      onPointerCancelCapture={(event) => outsideBoardTap.cancel(event)}
      onLostPointerCapture={(event) => outsideBoardTap.cancel(event)}
      onClickCapture={(event) => {
        if (!suppressOutsideTapClickRef.current || event.detail === 0) return
        suppressOutsideTapClickRef.current = false
        event.preventDefault()
        event.stopPropagation()
      }}>
      <TetrominoBackground />
      <header aria-hidden={hideHud || undefined} inert={hideHud || undefined} className={cn('relative z-20 mx-auto flex w-full max-w-[550px] flex-col gap-3 px-5 pb-6 transition-opacity', hideHud && 'pointer-events-none opacity-0')}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h1 className="poster-title text-[33px] leading-none">{gameTitle}</h1>
            <Button
              aria-label={t('classic.shapesTitle')}
              className="h-auto min-w-0 border-0 bg-transparent p-0 text-[24px] leading-none text-[var(--canvas-foreground)] opacity-40 font-black shadow-none hover:opacity-70 focus-visible:opacity-100"
              onClick={() => setShapesOpen(true)}
              size="icon"
              title={t('classic.shapesTitle')}
              type="button"
              variant="ghost"
            >?</Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              aria-label={t('common.fullScreen')}
              className="size-10 shrink-0 text-[var(--canvas-foreground)]"
              disabled={!gameDefinition || tutorialOpen}
              onClick={() => { setHudHidden(true); mainRef.current?.focus() }}
              size="icon"
              title={t('common.fullScreen')}
              type="button">
              <Maximize aria-hidden="true" />
            </Button>
            <Button
              aria-label={`${t('common.pause')} ${gameTitle}`}
              className="size-10 shrink-0 text-[var(--canvas-foreground)]"
              onClick={() => setPauseOpen(true)}
              size="icon"
              title={t('common.pause')}
              type="button">
              <Pause aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <AttemptProgressBar ariaLabel={attemptAriaLabel} moveCount={moveCount} requiredLockCount={requiredLockCount} unlockCount={unlockCount} />
          {bonus.length > 0 && <Button
            aria-label={t('bonus.title')}
            className="size-8 shrink-0 border-0 bg-transparent p-0 shadow-none"
            onClick={() => setBonusOpen(true)}
            size="icon"
            title={t('bonus.title')}
            type="button"
            variant="ghost"
          >
            <CareerStarIcon filled size={28} />
          </Button>}
          <p className="poster-kicker shrink-0 text-[16px] font-bold text-[var(--muted-text-color)]">{formatElapsedTime(elapsedSeconds)}</p>
        </div>
      </header>

      <div className="relative z-10 min-h-0 flex-1">
        {gameDefinition && tutorialSelectionReady &&
          <GameGrid
            boardHitTestRef={boardHitTestRef}
            boardInteractive={tutorialBoardInteractive}
            config={gameConfig ?? gameDefinition.config}
            emptyCellBorderOpacity={careerLevel?.rendering?.emptyCellBorderOpacity}
            emptyCellOpacity={careerLevel?.rendering?.emptyCellOpacity}
            edgeFadeEnabled={!hudHidden}
            entranceAnimation
            getCompletionResult={getCompletionResult}
            deferCompletionDialog={tutorialOpen}
            exitPath={careerLevel ? '/' : undefined}
            hasBonus={bonus.length > 0}
            gameDefinition={gameDefinition}
            gameDataForCopy={careerLevel ? createCareerGameDataForCopy(gameDefinition, careerLevel.bonus) : undefined}
            gameId={seed}
            gameMode={activeGameMode}
            hideGameControls={hideHud}
            highlightAreas={tutorialHighlightAreas}
            isCareerLevel={!!careerLevel}
            key={`${activeGameMode}:${seed}:${gameDefinition.version}:${tutorialBoardRevision}`}
            onElapsedSecondsChange={setElapsedSeconds}
            onEntranceAnimationComplete={careerTutorial ? handleTutorialGridEntranceComplete : undefined}
            onGameCompleted={careerLevel ? handleCareerGameCompleted : undefined}
            onCorrectVerification={() => setHudHidden(false)}
            onLocked={() => advanceTutorial('lock')}
            onMoveCountChange={setMoveCount}
            onNextGame={nextGame}
            onPauseOpenChange={setPauseOpen}
            onRestart={generatedCareerBoard && !careerBoardCompleted ? regenerateCareerBoard : undefined}
            restartNewBoardOnlyWhenUnstarted={generatedCareerBoard && !careerBoardCompleted}
            onRestartDialogOpenChange={handleRestartDialogOpenChange}
            onRestartRequested={suspendTutorialForRestart}
            onRestarted={handleTutorialRestarted}
            onSelected={() => advanceTutorial('select')}
            onUnlocked={() => advanceTutorial('unlock')}
            onUnlockCountChange={setUnlockCount}
            paused={pauseOpen}
            persistSelection={careerTutorial ? false : undefined}
            pieces={gameDefinition.pieces}
            showCornerMarkers={careerLevel?.rendering?.showCornerMarkers}
            suspended={shapesOpen || bonusOpen}
            tutorialControlIds={tutorialControlIds}
          />}
        {!gameDefinition && !generationError &&
          <p className="px-5 text-center text-[11px] font-bold uppercase">{t('classic.generating')}</p>
        }
        {generationError &&
          <p className="px-5 text-center text-[11px] font-bold text-[var(--coral)]" role="alert">{generationError}</p>
        }
      </div>
      <BonusDialog bonus={bonus} onOpenChange={setBonusOpen} open={bonusOpen} />
      <ClassicShapesDialog onOpenChange={setShapesOpen} open={shapesOpen} />
    </main>
  )
}

export function Play() {
  const [searchParams] = useSearchParams()
  const gameMode = searchParams.get('mode')
  const requestedSeed = searchParams.get('seed')
  const careerSeed = searchParams.get('career')
  const careerGenerationRef = useRef<CareerLevelGeneration | null>(null)
  const [careerGeneration, setCareerGeneration] = useState<CareerLevelGeneration | null>(null)

  useEffect(() => {
    if (careerSeed === null) {
      careerGenerationRef.current = null
      setCareerGeneration(null)
      return
    }
    if (careerGenerationRef.current !== null) {
      setCareerGeneration(careerGenerationRef.current)
      return
    }

    let active = true
    void loadCareerLevelGeneration()
      .then((generation) => {
        if (!active) return
        careerGenerationRef.current = generation
        setCareerGeneration(generation)
      })
      .catch(() => {
        if (!active) return
        careerGenerationRef.current = EMPTY_CAREER_LEVEL_GENERATION
        setCareerGeneration(EMPTY_CAREER_LEVEL_GENERATION)
      })
    return () => {
      active = false
    }
  }, [careerSeed])

  function handleInfiniteRepeatCompleted(infiniteRepeat: NonNullable<ResolvedCareerLevel['infiniteRepeat']>) {
    const currentGeneration = careerGenerationRef.current ?? EMPTY_CAREER_LEVEL_GENERATION
    const nextGeneration = extendCareerLevelGeneration(currentGeneration, infiniteRepeat)
    if (nextGeneration === currentGeneration) return
    careerGenerationRef.current = nextGeneration
    setCareerGeneration(nextGeneration)
    void saveCareerLevelGeneration(nextGeneration)
  }

  if (careerSeed !== null && careerGeneration === null) return null
  const resolvedCareerGeneration = careerGeneration ?? EMPTY_CAREER_LEVEL_GENERATION
  const careerLevel = careerSeed === null ? null : getCareerLevel(careerSeed, resolvedCareerGeneration)

  if (careerSeed !== null && !careerLevel) return <Navigate replace to="/play/levels" />
  if (careerLevel) return <GameSession careerGeneration={resolvedCareerGeneration} careerLevel={careerLevel} gameMode={getCareerLevelGameMode(careerLevel)} key={`career:${careerLevel.id}`} onInfiniteRepeatCompleted={handleInfiniteRepeatCompleted} requestedSeed={getCareerGameId(careerLevel)} />

  if (!isGameMode(gameMode)) return <Navigate replace to="/play/levels" />

  return <GameSession gameMode={gameMode} key={`${gameMode}:${requestedSeed ?? 'new'}`} requestedSeed={requestedSeed} />
}

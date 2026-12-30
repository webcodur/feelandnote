/*
  파일명: components/features/game/suikoden/CheondoApp.tsx
  기능: 천도 v2 최상위
  책임: 전체 화면 층을 띄우고, 인물 명부를 한 번 받아 제목 → 주군 고르기 → 판 → 결과로 잇는다.
        판이 바뀔 때마다 자동 저장하고 성도(인물 기록)를 갱신한다.
*/
'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale } from 'next-intl'
import { Z_INDEX } from '@/constants/zIndex'
import { lockBodyScroll, unlockBodyScroll } from '@/lib/scrollLock'
import { setGameFullScreenLayer } from '@/components/layout/musicPlayerSlots'
import { useRegisterGameAudio } from '@/contexts/GameAudioContext'
import { recordCodex, recordLord } from '@/lib/game/suikoden/codex'
import { clearSave, loadGame, readSaveMeta, saveGame, type SaveMeta } from '@/lib/game/suikoden/save'
import type { Difficulty, GameState } from '@/lib/game/suikoden/types'
import { createGame } from '@/lib/game/suikoden/world'
import { CheondoContext, type CheondoCtx } from './context'
import { useRoster, useVoice } from './hooks/useCheondoData'
import { useSuikodenAudio } from './hooks/useSuikodenAudio'
import { getText, resolveLocale } from './i18n'
import CodexScreen from './screens/CodexScreen'
import GameScreen from './screens/GameScreen'
import HeroSheet from './panels/HeroSheet'
import HowToModal from './panels/HowToModal'
import LordSelect from './screens/LordSelect'
import Prologue from './screens/Prologue'
import TitleScreen from './screens/TitleScreen'
import { GameButton, PanelBody, PanelFoot, PanelTitle } from './ui/Frame'
import { Modal, ToastStack, useToasts } from './ui/Overlay'
import { INK } from './ui/theme'
import CHEONDO_CSS from './ui/styles'

type Screen = 'title' | 'select' | 'game' | 'codex'

interface CheondoAppProps {
  onExit: () => void
}

export default function CheondoApp({ onExit }: CheondoAppProps) {
  const locale = resolveLocale(useLocale())
  const T = useMemo(() => getText(locale), [locale])
  const audio = useSuikodenAudio()
  useRegisterGameAudio(audio.audioControls)
  const { roster, status, retry } = useRoster()
  const [screen, setScreen] = useState<Screen>('title')
  const [game, setGame] = useState<GameState | null>(null)
  const gameRef = useRef<GameState | null>(null)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const setRoot = useCallback((element: HTMLDivElement | null) => { rootRef.current = element; setGameFullScreenLayer(element) }, [])
  // 이 컴포넌트는 브라우저에서만 불러온다(SuikodenSlot의 dynamic ssr:false) — 저장 칸을 바로 읽어도 된다
  const [saveMeta, setSaveMeta] = useState<SaveMeta | null>(() => readSaveMeta())
  const [saveOk, setSaveOk] = useState(true)
  const [intro, setIntro] = useState(false)
  const [howTo, setHowTo] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)
  const [sheetHero, setSheetHero] = useState<string | null>(null)
  const { toasts, push } = useToasts()
  const voice = useVoice(locale, audio.sfxMuted)
  const flushSave = useCallback(() => {
    const latest = gameRef.current
    if (!latest) return
    if (latest.outcome) clearSave()
    else saveGame(latest)
    recordCodex(latest)
  }, [])

  useEffect(() => {
    const previousFocus = document.activeElement
    lockBodyScroll()
    // 사이트가 늘 비워 두는 스크롤바 자리까지 덮는다 — 두면 게임 오른쪽에 밝은 띠가 남는다
    const page = document.documentElement
    const gutter = page.style.scrollbarGutter
    page.style.scrollbarGutter = 'auto'
    rootRef.current?.focus({ preventScroll: true })
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.defaultPrevented || !rootRef.current) return
      // 창이 떠 있으면 맨 위 창 안에서만 돈다
      const scope = [...rootRef.current.querySelectorAll<HTMLElement>('[data-layer]')].at(-1) ?? rootRef.current
      const controls = [...scope.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')].filter(el => el.tabIndex >= 0).filter(el => el.getClientRects().length > 0)
      const first = controls[0], last = controls.at(-1)
      if (!first || !last) return
      if (!scope.contains(document.activeElement) || document.activeElement === scope) { event.preventDefault(); (event.shiftKey ? last : first).focus() }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', trapFocus)
    window.addEventListener('pagehide', flushSave)
    return () => {
      flushSave()
      window.removeEventListener('keydown', trapFocus)
      window.removeEventListener('pagehide', flushSave)
      unlockBodyScroll()
      page.style.scrollbarGutter = gutter
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [flushSave])

  // 자동 저장 + 성도 기록 — 판이 바뀔 때마다(잠깐 모아서)
  useEffect(() => {
    gameRef.current = game
    if (!game) return
    const id = window.setTimeout(() => {
      if (game.outcome) {
        clearSave()
        setSaveMeta(null)
      } else {
        const ok = saveGame(game)
        setSaveOk(ok)
        if (ok) setSaveMeta(readSaveMeta())
      }
      recordCodex(game)
    }, 350)
    return () => window.clearTimeout(id)
  }, [game])

  // 곡 고르기
  const bgmState = useMemo(() => {
    if (screen !== 'game' || !game) return screen === 'codex' ? 'codex' : screen === 'select' ? 'select' : 'title'
    if (game.outcome) return game.outcome.kind === 'unified' || game.outcome.kind === 'mandate' ? 'win' : 'lose'
    if (game.battle) return 'battle'
    return game.phase === 'wander' ? 'wander' : 'strategy'
  }, [screen, game])
  const { setBgm, stopAll } = audio
  useEffect(() => { setBgm(bgmState) }, [bgmState, setBgm])
  useEffect(() => () => stopAll(), [stopAll])

  const exit = useCallback(() => {
    flushSave()
    stopAll()
    onExit()
  }, [onExit, stopAll, flushSave])

  // ESC — 판 밖에서는 한 단계 뒤로
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (screen === 'select' || screen === 'codex') { setScreen('title'); return }
      if (screen === 'title' && !howTo) exit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, howTo, exit])

  const startNew = useCallback((lordId: string, difficulty: Difficulty) => {
    if (!roster) return
    const state = createGame(roster, { lordId, difficulty })
    recordLord(lordId)
    audio.sfx('start')
    setGame(state)
    setIntro(true)
    setScreen('game')
  }, [roster, audio])

  const continueGame = useCallback(() => {
    if (!roster) return
    const state = loadGame(roster)
    if (!state) { setSaveMeta(null); push(T.toast.errors.default, 'bad'); return }
    setGame(state)
    setScreen('game')
  }, [roster, push, T])

  const ctx = useMemo<CheondoCtx | null>(() => (roster ? {
    roster, locale, T, sfx: audio.sfx, voice, toast: push, openHero: setSheetHero,
  } : null), [roster, locale, T, audio.sfx, voice, push])

  const body = (
    <div
      ref={setRoot}
      role="dialog"
      aria-modal="true"
      aria-label={T.appName}
      tabIndex={-1}
      className="cheondo-root theme-dark fixed inset-0 overflow-hidden outline-none"
      style={{ zIndex: Z_INDEX.top, background: INK.bg, color: INK.text, isolation: 'isolate' }}
    >
      <style>{CHEONDO_CSS}</style>
      {status !== 'ready' || !ctx ? (
        <LoadingScreen status={status} onRetry={retry} onExit={exit} text={T} />
      ) : (
        <CheondoContext.Provider value={ctx}>
          {screen === 'title' && (
            <TitleScreen
              saveMeta={saveMeta}
              onContinue={continueGame}
              onNew={() => (saveMeta ? setConfirmNew(true) : setScreen('select'))}
              onCodex={() => setScreen('codex')}
              onHowTo={() => setHowTo(true)}
              onExit={exit}
            />
          )}
          {screen === 'select' && <LordSelect onBack={() => setScreen('title')} onStart={startNew} />}
          {screen === 'codex' && <CodexScreen onBack={() => setScreen('title')} />}
          {screen === 'game' && game && (
            <GameScreen
              game={game}
              setGame={setGame}
              saveOk={saveOk}
              onTitle={() => { flushSave(); setGame(null); setScreen('title') }}
              onExit={exit}
              audio={audio}
            />
          )}
          {screen === 'game' && game && intro && <Prologue lordName={roster?.byId.get(game.lordId)?.name ?? ''} onDone={() => setIntro(false)} />}
          <HowToModal open={howTo} onClose={() => setHowTo(false)} />
          <Modal open={confirmNew} onClose={() => setConfirmNew(false)} width={420} label={T.title.newGame}>
            <PanelTitle title={T.title.newGame} />
            <PanelBody><p className="text-sm leading-relaxed text-cd-text">{T.title.overwrite}</p></PanelBody>
            <PanelFoot>
              <GameButton data-autofocus onClick={() => setConfirmNew(false)}>{T.cancel}</GameButton>
              <GameButton variant="danger" onClick={() => { setConfirmNew(false); setScreen('select') }}>{T.title.overwriteYes}</GameButton>
            </PanelFoot>
          </Modal>
          <HeroSheet heroId={sheetHero} game={screen === 'game' ? game : null} onClose={() => setSheetHero(null)} />
          <ToastStack toasts={toasts} />
        </CheondoContext.Provider>
      )}
    </div>
  )
  return createPortal(body, document.body)
}

function LoadingScreen({ status, onRetry, onExit, text }: { status: string; onRetry: () => void; onExit: () => void; text: ReturnType<typeof getText> }) {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="flex flex-col items-center gap-5 text-center">
        {status === 'error' ? (
          <>
            <p className="max-w-xs text-sm text-cd-sub">{text.loadFailed}</p>
            <div className="flex gap-2">
              <GameButton onClick={onExit} variant="quiet">{text.exit}</GameButton>
              <GameButton onClick={onRetry} variant="primary">{text.retry}</GameButton>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-4" role="status">
            <span aria-hidden className="size-9 animate-spin rounded-full border-2 border-cd-line border-t-cd-gold-bright" />
            <p className="text-sm text-cd-sub">{text.loading}…</p>
          </div>
        )}
      </div>
    </div>
  )
}

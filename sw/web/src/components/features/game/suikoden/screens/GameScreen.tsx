/*
  천도 v2 — 판 하나: 방랑·전략·합전·결과를 상태에 따라 갈아 끼우고, 판 안 차림표(ESC)를 쥔다.
*/
'use client'

import { useEffect, useState } from 'react'
import { Volume2, VolumeX, Music, Play, Home, LogOut } from 'lucide-react'
import type { GameState } from '@/lib/game/suikoden/types'
import BattleScreen from '../battle/BattleScreen'
import { useCheondo } from '../context'
import type { useSuikodenAudio } from '../hooks/useSuikodenAudio'
import { GameButton, PanelBody, PanelTitle, Toggle } from '../ui/Frame'
import { Modal } from '../ui/Overlay'
import ResultScreen from './ResultScreen'
import StrategyScreen from './StrategyScreen'
import WanderScreen from './WanderScreen'

interface GameScreenProps {
  game: GameState
  setGame: (s: GameState) => void
  saveOk: boolean
  onTitle: () => void
  onExit: () => void
  audio: ReturnType<typeof useSuikodenAudio>
}

export default function GameScreen({ game, setGame, saveOk, onTitle, onExit, audio }: GameScreenProps) {
  const { T } = useCheondo()
  const [menu, setMenu] = useState(false)

  // 전투·결과 화면에서는 ESC가 차림표를 연다(전략 화면은 스스로 처리)
  useEffect(() => {
    if (game.phase === 'strategy' && !game.battle) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); setMenu(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [game.phase, game.battle])

  let body
  if (game.outcome) body = <ResultScreen game={game} onTitle={onTitle} />
  else if (game.battle) body = <BattleScreen game={game} setGame={setGame} />
  else if (game.phase === 'wander' && game.wander) body = <WanderScreen game={game} setGame={setGame} onMenu={() => setMenu(true)} />
  else body = <StrategyScreen game={game} setGame={setGame} onMenu={() => setMenu(true)} />

  return (
    <>
      {body}
      {!saveOk && (
        <div role="status" className="pointer-events-none absolute left-1/2 top-14 z-30 w-[min(92vw,30rem)] -translate-x-1/2 rounded-control border px-3 py-2 border-cd-seal/70 bg-cd-panel text-center text-sm font-medium text-cd-seal-text">
          {T.saveWarn}
        </div>
      )}
      <Modal open={menu} onClose={() => setMenu(false)} width={380} label={T.menu}>
        <PanelTitle title={T.menu} sub={saveOk ? T.saved : T.saveWarn} />
        <PanelBody className="gap-2">
          <GameButton data-autofocus variant="primary" onClick={() => setMenu(false)} className="w-full"><Play size={16} aria-hidden />{T.resume}</GameButton>
          <div className="my-1 flex flex-col divide-y divide-cd-hair rounded-control border border-cd-hair">
            <Toggle on={!audio.bgmMuted} onChange={audio.toggleBgmMuted} className="my-0 h-12 w-full px-3 pointer-coarse:h-12"><span className="flex flex-1 items-center gap-2"><Music size={16} aria-hidden />{T.music}</span></Toggle>
            <Toggle on={!audio.sfxMuted} onChange={audio.toggleSfxMuted} className="my-0 h-12 w-full px-3 pointer-coarse:h-12"><span className="flex flex-1 items-center gap-2">{audio.sfxMuted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}{T.sound}</span></Toggle>
          </div>
          <GameButton onClick={() => { setMenu(false); onTitle() }} className="w-full"><Home size={16} aria-hidden />{T.toTitle}</GameButton>
          <GameButton variant="quiet" onClick={onExit} className="w-full"><LogOut size={16} aria-hidden />{T.exit}</GameButton>
        </PanelBody>
      </Modal>
    </>
  )
}

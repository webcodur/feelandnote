/*
  천도 v2 — 길잡이
*/
'use client'

import { useCheondo } from '../context'
import { GameButton, PanelBody, PanelFoot, PanelTitle } from '../ui/Frame'
import { Modal } from '../ui/Overlay'

export default function HowToModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { T } = useCheondo()
  return (
    <Modal open={open} onClose={onClose} width={620} label={T.howTo.title}>
      <PanelTitle title={T.howTo.title} sub={T.tagline} />
      <PanelBody>
      <ol className="flex flex-col gap-4">
        {T.howTo.steps.map(({ title, body: desc }, i) => (
          <li key={title} className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-cd-line-strong text-sm font-semibold tabular-nums text-cd-gold-bright">{i + 1}</span>
            <div>
              <p className="text-base font-semibold text-cd-text">{title}</p>
              <p className="text-sm leading-relaxed text-cd-sub">{desc}</p>
            </div>
          </li>
        ))}
      </ol>
      </PanelBody>
      <PanelFoot><GameButton data-autofocus variant="primary" onClick={onClose}>{T.ok}</GameButton></PanelFoot>
    </Modal>
  )
}

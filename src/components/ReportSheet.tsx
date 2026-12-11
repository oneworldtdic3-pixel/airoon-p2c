import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../data/AppProvider'
import { REPORT_REASONS, reportContent, useBlocks, type ReportReason, type ReportTarget } from '../data/moderation'
import { BottomSheet } from './ui'

const NAMES = { photo: '사진을', comment: '댓글을', quote: '문구를' } as const

/** 신고·차단 시트. 사진 시트 위에 겹쳐 뜨도록 body 로 포털 */
export default function ReportSheet({ target, onClose, toast }: { target: ReportTarget | null; onClose: () => void; toast: (m: string) => void }) {
  const { user } = useApp()
  const { ids, block } = useBlocks(user?.id ?? null)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmBlock, setConfirmBlock] = useState(false)
  useEffect(() => { if (target) { setReason(null); setDetail(''); setConfirmBlock(false) } }, [target])
  if (!target) return null
  const name = NAMES[target.type]
  const blocked = ids.has(target.userId)

  const submit = async () => {
    if (!reason) return
    setBusy(true)
    const err = await reportContent(target, reason, detail)
    setBusy(false)
    if (err) return toast(err)
    onClose()
    toast('신고를 접수했어요. 운영진이 확인한 뒤 조치합니다')
  }
  const doBlock = async () => {
    setBusy(true)
    const err = await block(target.userId)
    setBusy(false)
    if (err) return toast(err)
    onClose()
    toast('차단했어요. 이제 이 사람의 게시물이 보이지 않아요')
  }

  return createPortal(
    <BottomSheet open onClose={() => !busy && onClose()} title="신고·차단">
      <p className="eyebrow mb-2">이 {name} 신고하는 이유</p>
      <ul className="divide-y hairline border-y" role="radiogroup" aria-label="신고 이유">
        {REPORT_REASONS.map((r) => (
          <li key={r.value}>
            <label className="flex min-h-[48px] cursor-pointer items-center gap-3 py-2.5">
              <input type="radio" name="report-reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="h-5 w-5 accent-deep" />
              <span className="text-[15px] font-semibold">{r.label}</span>
            </label>
          </li>
        ))}
      </ul>
      <textarea
        value={detail}
        onChange={(e) => setDetail(e.target.value.slice(0, 300))}
        rows={2}
        placeholder="더 알려 주실 내용이 있으면 적어 주세요 (선택)"
        className="field mt-3 resize-none text-[14px]"
      />
      <button type="button" disabled={!reason || busy} onClick={() => void submit()} className="btn mt-3 w-full">{busy ? '…' : '신고하기'}</button>
      <p className="mt-2 text-[12px] leading-relaxed text-sub">신고는 운영진에게만 전달되고, 올린 사람에게는 누가 신고했는지 알리지 않아요. 여러 명이 신고한 게시물은 확인 전까지 먼저 가려집니다.</p>

      <div className="mt-6 border-t hairline pt-4">
        <p className="text-[15px] font-bold">이 사람 차단</p>
        <p className="mt-1 text-[13px] leading-relaxed text-sub">차단하면 이 사람의 사진·댓글·문구가 내 화면에 보이지 않아요. 더보기 → 차단한 사용자에서 언제든 풀 수 있어요.</p>
        {blocked ? (
          <button type="button" disabled className="btn-ghost mt-3 w-full">이미 차단한 사람이에요</button>
        ) : confirmBlock ? (
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} onClick={() => setConfirmBlock(false)} className="btn-ghost flex-1">취소</button>
            <button type="button" disabled={busy} onClick={() => void doBlock()} className="btn flex-1 !bg-red-500 !bg-none">{busy ? '…' : '차단 확정'}</button>
          </div>
        ) : (
          <button type="button" disabled={busy} onClick={() => setConfirmBlock(true)} className="btn-ghost mt-3 w-full !text-red-500">차단하기</button>
        )}
      </div>
    </BottomSheet>,
    document.body,
  )
}

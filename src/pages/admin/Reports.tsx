import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase, photoUrl } from '../../lib/supabase'
import { resolveSeedArt } from '../../data/art'
import { toMessage } from '../../data/errors'
import { REPORT_REASONS, type ReportType } from '../../data/moderation'
import { timeAgo } from '../../lib/format'

type Row = {
  target_type: ReportType; target_id: string; target_nickname: string; reports: number; reasons: string[]; details: string[]
  last_at: string; status: 'open' | 'hidden' | 'dismissed'; preview: string; is_hidden: boolean
}
const TYPE = { photo: '사진', comment: '댓글', quote: '문구' } as const
const REASON = Object.fromEntries(REPORT_REASONS.map((r) => [r.value, r.label])) as Record<string, string>
const STATUS = { open: '처리 전', hidden: '숨김 확정', dismissed: '문제없음' } as const

export function useOpenReports() {
  return useQuery({
    queryKey: ['admin-open-reports'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_open_reports')
      return error ? 0 : ((data as number | null) ?? 0)
    },
  })
}

/** 관리자 신고함: 게시물별로 묶어 보여 주고 숨김 확정 / 문제없음 처리 */
export default function Reports({ toast }: { toast: (m: string) => void }) {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['admin-reports'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_reports')
      if (error) throw error
      return (data ?? []) as Row[]
    },
  })
  const act = async (r: Row, action: 'hide' | 'dismiss') => {
    const { error } = await supabase.rpc('admin_handle_report', { p_type: r.target_type, p_id: r.target_id, p_action: action })
    if (error) return toast(toMessage(error))
    await Promise.all(['admin-reports', 'admin-open-reports', 'photos', 'quotes', 'comments'].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    toast(action === 'hide' ? '숨김으로 확정했습니다' : '문제없음으로 처리하고 다시 공개했습니다')
  }

  if (q.isLoading) return <p className="text-[13px] text-sub">불러오는 중</p>
  if (q.error) return <p className="text-[13px] text-red-500">{toMessage(q.error)}</p>
  const rows = q.data ?? []
  return (
    <div>
      <p className="mb-3 text-[12px] leading-relaxed text-sub">이용자가 신고한 사진·댓글·문구입니다. 서로 다른 3명이 신고하면 자동으로 먼저 가려집니다. 확인 후 &lsquo;숨김 확정&rsquo; 또는 &lsquo;문제없음&rsquo;을 눌러 주세요. 사진을 완전히 지우려면 &lsquo;사진&rsquo; 탭을 쓰세요.</p>
      {rows.length ? (
        <ul className="divide-y hairline border-y">
          {rows.map((r) => (
            <li key={`${r.target_type}:${r.target_id}`} className={`flex gap-3 py-3 ${r.status === 'open' ? '' : 'opacity-60'}`}>
              {r.target_type === 'photo' && !r.preview.startsWith('(') ? (
                <img src={r.preview.startsWith('seed:') ? resolveSeedArt(r.preview) : photoUrl(r.preview)} alt="신고된 사진" className="h-16 w-16 shrink-0 rounded-md object-cover" />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="text-[12px] text-sub">
                  <span className={`font-extrabold ${r.status === 'open' ? 'text-ember' : 'text-deep'}`}>{STATUS[r.status]}</span>
                  {' · '}{TYPE[r.target_type]} · {r.target_nickname} · 신고 <span className="tnum">{r.reports}</span>건 · {timeAgo(r.last_at)}{r.is_hidden ? ' · 지금 가려짐' : ''}
                </p>
                {r.target_type !== 'photo' && <p className="mt-0.5 break-words text-[14px] font-semibold">{r.preview}</p>}
                <p className="mt-0.5 text-[12px] text-sub">{r.reasons.map((x) => REASON[x] ?? x).join(', ')}</p>
                {r.details.length > 0 && <p className="mt-0.5 break-words text-[12px] text-gray-500">“{r.details.join('” “')}”</p>}
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void act(r, 'hide')} className="rounded-full bg-ink px-3 py-1.5 text-[12px] font-bold text-white">숨김 확정</button>
                  <button type="button" onClick={() => void act(r, 'dismiss')} className="rounded-full border hairline px-3 py-1.5 text-[12px] font-bold text-sub">문제없음</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-[13px] text-sub">들어온 신고가 없습니다.</p>
      )}
    </div>
  )
}

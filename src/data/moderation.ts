import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { toMessage } from './errors'

/** 신고·차단 (구글플레이 사용자 제작 콘텐츠 정책) */
export type ReportType = 'photo' | 'comment' | 'quote'
export type ReportTarget = { type: ReportType; id: string; userId: string }

export const REPORT_REASONS = [
  { value: 'spam', label: '스팸·광고' },
  { value: 'sexual', label: '음란하거나 선정적인 내용' },
  { value: 'abuse', label: '욕설·혐오·괴롭힘' },
  { value: 'privacy', label: '개인정보 노출·사칭' },
  { value: 'other', label: '기타' },
] as const
export type ReportReason = (typeof REPORT_REASONS)[number]['value']

export async function reportContent(t: ReportTarget, reason: ReportReason, detail: string): Promise<string | null> {
  const { error } = await supabase.rpc('report_content', { p_type: t.type, p_id: t.id, p_reason: reason, p_detail: detail.trim() || null })
  return error ? toMessage(error) : null
}

export type BlockedUser = { blocked_id: string; nickname: string; created_at: string }

/** 내가 차단한 사람. 같은 키를 쓰므로 여러 화면에서 불러도 요청은 한 번 */
export function useBlocks(uid: string | null) {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['blocks', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_blocks')
      if (error) return [] as BlockedUser[] // SQL 적용 전에도 앱이 멈추지 않게
      return (data ?? []) as BlockedUser[]
    },
  })
  const list = uid ? q.data ?? [] : []
  const ids = new Set(list.map((b) => b.blocked_id))
  const refresh = () => qc.invalidateQueries({ queryKey: ['blocks', uid] })
  const block = async (userId: string) => {
    const { error } = await supabase.rpc('block_user', { p_user: userId })
    if (error) return toMessage(error)
    await refresh()
    return null
  }
  const unblock = async (userId: string) => {
    const { error } = await supabase.from('user_blocks').delete().eq('blocker_id', uid!).eq('blocked_id', userId)
    if (error) return toMessage(error)
    await refresh()
    return null
  }
  return { list, ids, block, unblock }
}

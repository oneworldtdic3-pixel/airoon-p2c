import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase, photoUrl } from '../lib/supabase'
import { shrinkImage } from '../lib/image'
import { resolveSeedArt } from './art'
import { toMessage } from './errors'
import { useBlocks } from './moderation'
import type { AppNotification, Banner, Booking, ParkingBooking, Photo, Profile, Program, ProgramSession, ShowerBooking, ShowerSlot, SpotTag } from './types'

export type Result = { ok: true } | { ok: false; error: string }
const fail = (e: unknown): Result => ({ ok: false, error: toMessage(e) })

interface Ctx {
  ready: boolean
  user: Profile | null
  sendOtp: (phone: string) => Promise<Result>
  verifyOtp: (phone: string, otp: string, profile?: { nickname?: string; consent?: boolean }) => Promise<Result>
  logout: () => Promise<void>
  /** 회원 탈퇴 — 내 사진 파일을 지우고 계정과 모든 기록(예약·사진·댓글·응모·알림)을 삭제한 뒤 로그아웃 */
  deleteAccount: () => Promise<Result>
  /** 닉네임 변경(중복·길이 검사) */
  updateNickname: (nickname: string) => Promise<Result>
  /** 가입 전 닉네임 중복 확인 */
  nicknameAvailable: (nickname: string) => Promise<boolean>
  /** 카카오·구글 OAuth. 리다이렉트 전에 동의 상태를 보관했다가 로그인 후 프로필에 반영 */
  signInWithProvider: (provider: 'kakao' | 'google', opts?: { consent?: boolean; returnTo?: string }) => Promise<Result>
  /** 네이버 — Edge Function 경유. link=true 면 로그인한 계정에 연결 */
  signInWithNaver: (opts?: { consent?: boolean; returnTo?: string; link?: boolean }) => Promise<Result>
  /** 네이버 복귀 토큰(magic link hashed token)으로 세션 확립 */
  completeNaver: (tokenHash: string) => Promise<Result>
  /** 계정 연결 — 카카오/구글은 Supabase linkIdentity, 휴대폰은 phone_change OTP */
  linkProvider: (provider: 'kakao' | 'google', returnTo?: string) => Promise<Result>
  startPhoneLink: (phone: string) => Promise<Result>
  verifyPhoneLink: (phone: string, otp: string) => Promise<Result>
  /** 현재 계정에 붙은 로그인 수단 */
  identities: { phone: string | null; providers: string[]; naver: boolean }

  programs: Program[]
  sessions: ProgramSession[]
  bookings: Booking[]
  bookSession: (sessionId: string) => Promise<Result & { booking?: Booking }>
  cancelBooking: (bookingId: string) => Promise<Result>

  slots: ShowerSlot[]
  showerBookings: ShowerBooking[]
  bookShower: (slotId: string) => Promise<Result>
  cancelShower: (id: string) => Promise<Result>

  parking: ParkingBooking | null
  saveParking: (zone: 'P1' | 'P2', car: string, dates: string[]) => Promise<Result>

  photos: Photo[]
  likedIds: Set<string>
  toggleLike: (photoId: string) => Promise<Result>
  uploadPhoto: (file: File, spot: SpotTag) => Promise<Result>

  notifications: AppNotification[]
  banners: Banner[]
  consent: boolean
  setConsent: (v: boolean) => Promise<Result>
  luckyEntered: boolean
  enterLuckyDraw: () => Promise<Result>
}

const AppCtx = createContext<Ctx | null>(null)
export const useApp = () => {
  const c = useContext(AppCtx)
  if (!c) throw new Error('AppProvider missing')
  return c
}

/** 010-1234-5678 → +821012345678 */
export const toE164 = (phone: string) => '+82' + phone.replace(/\D/g, '').replace(/^0/, '')

export function AppProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const uid = session?.user.id ?? null

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      // 소셜 로그인 리다이렉트 복귀: 보관해 둔 동의 값을 프로필에 적용
      if (event === 'SIGNED_IN' && s) {
        try {
          const raw = sessionStorage.getItem('sansa:pending-profile')
          if (raw) {
            sessionStorage.removeItem('sansa:pending-profile')
            const pending = JSON.parse(raw) as { consent?: boolean }
            if (pending.consent !== undefined) void supabase.from('profiles').update({ kakao_alimtalk_consent: pending.consent }).eq('id', s.user.id)
          }
        } catch { /* ignore */ }
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // ---- 조회 -------------------------------------------------------------
  const profileQ = useQuery({
    queryKey: ['profile', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid!).single()
      if (error) throw error
      return data as Profile
    },
  })
  const programsQ = useQuery({ queryKey: ['programs'], queryFn: async () => (await supabase.from('programs').select('*').eq('is_active', true).order('sort')).data as Program[] })
  const sessionsQ = useQuery({ queryKey: ['sessions'], queryFn: async () => (await supabase.from('program_sessions').select('*').eq('is_active', true).order('starts_at')).data as ProgramSession[] })
  const slotsQ = useQuery({ queryKey: ['slots'], queryFn: async () => (await supabase.from('shower_slots').select('*').order('starts_at')).data as ShowerSlot[] })
  const notiQ = useQuery({ queryKey: ['notifications'], queryFn: async () => (await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)).data as AppNotification[] })
  const bannersQ = useQuery({
    queryKey: ['banners'],
    queryFn: async () => ((await supabase.from('banners').select('*').eq('is_active', true).order('sort')).data as Omit<Banner, 'image'>[]).map((b) => ({ ...b, image: resolveSeedArt(b.image_path) })),
  })
  const photosQ = useQuery({
    queryKey: ['photos'],
    staleTime: 0,
    refetchInterval: 20_000, // Realtime 이 끊겨도(백그라운드 전환 등) 20초 안에는 따라잡는다
    queryFn: async () => {
      const { data } = await supabase.from('photos').select('*, profiles!photos_user_id_fkey(nickname)').order('created_at', { ascending: false }).limit(200)
      return ((data ?? []) as (Omit<Photo, 'url' | 'nickname'> & { profiles: { nickname: string } | null })[]).map(({ profiles, ...p }) => ({
        ...p, nickname: profiles?.nickname ?? '산사러', url: p.storage_path.startsWith('seed:') ? resolveSeedArt(p.storage_path) : photoUrl(p.storage_path),
      })) as Photo[]
    },
  })
  // 내가 차단한 사람의 사진은 목록에서 뺀다 (관리자는 전부 본다)
  const blocks = useBlocks(uid)
  const blockKey = blocks.list.map((b) => b.blocked_id).join(',')
  const photos = useMemo(() => {
    const all = photosQ.data ?? []
    if (!blockKey || profileQ.data?.is_admin) return all
    const ids = new Set(blockKey.split(','))
    return all.filter((p) => !ids.has(p.user_id))
  }, [photosQ.data, blockKey, profileQ.data?.is_admin])
  const mineQ = useQuery({
    queryKey: ['mine', uid],
    enabled: !!uid,
    queryFn: async () => {
      // 관리자는 RLS 상 모든 사람의 예약을 읽을 수 있으므로, '내 것' 은 반드시 user_id 로 걸러낸다
      const [b, s, p, l, ld] = await Promise.all([
        supabase.from('bookings').select('*').eq('user_id', uid!).eq('status', 'confirmed'),
        supabase.from('shower_bookings').select('*').eq('user_id', uid!).eq('status', 'confirmed'),
        supabase.from('parking_bookings').select('*').eq('user_id', uid!).maybeSingle(),
        supabase.from('photo_likes').select('photo_id').eq('user_id', uid!),
        supabase.from('lucky_draw_entries').select('id').eq('user_id', uid!).maybeSingle(),
      ])
      return {
        bookings: (b.data ?? []) as Booking[],
        showerBookings: (s.data ?? []) as ShowerBooking[],
        parking: (p.data ?? null) as ParkingBooking | null,
        likedIds: new Set(((l.data ?? []) as { photo_id: string }[]).map((x) => x.photo_id)),
        luckyEntered: !!ld.data,
      }
    },
  })

  // ---- Realtime: 변경 시 해당 쿼리만 무효화 ------------------------------
  useEffect(() => {
    const ch = supabase.channel('app')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'photos' }, () => qc.invalidateQueries({ queryKey: ['photos'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => qc.invalidateQueries({ queryKey: ['notifications'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'program_sessions' }, () => qc.invalidateQueries({ queryKey: ['sessions'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shower_slots' }, () => qc.invalidateQueries({ queryKey: ['slots'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'banners' }, () => qc.invalidateQueries({ queryKey: ['banners'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quotes' }, () => qc.invalidateQueries({ queryKey: ['quotes'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'press_articles' }, () => qc.invalidateQueries({ queryKey: ['press'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'popups' }, () => qc.invalidateQueries({ queryKey: ['popups'] }))
      .subscribe()
    // 모바일 브라우저는 백그라운드에서 웹소켓을 끊는다 — 앞으로 돌아오면 바뀐 것을 한 번에 다시 받는다
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      for (const k of ['photos', 'notifications', 'sessions', 'slots', 'banners', 'press', 'popups']) void qc.invalidateQueries({ queryKey: [k] })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => { document.removeEventListener('visibilitychange', onVisible); supabase.removeChannel(ch) }
  }, [qc])

  const refreshMine = useCallback(() => qc.invalidateQueries({ queryKey: ['mine', uid] }), [qc, uid])
  const rpc = useCallback(async (fn: string, args?: Record<string, unknown>) => {
    const { data, error } = await supabase.rpc(fn, args)
    if (error) throw error
    return data
  }, [])

  // ---- 인증 -------------------------------------------------------------
  const sendOtp: Ctx['sendOtp'] = async (phone) => {
    const { error } = await supabase.auth.signInWithOtp({ phone: toE164(phone) })
    return error ? fail(error) : { ok: true }
  }
  const verifyOtp: Ctx['verifyOtp'] = async (phone, otp, profile) => {
    const { data, error } = await supabase.auth.verifyOtp({ phone: toE164(phone), token: otp, type: 'sms' })
    if (error) return fail(error)
    const patch: Record<string, unknown> = {}
    if (profile?.nickname?.trim()) patch.nickname = profile.nickname.trim()
    if (profile?.consent !== undefined) patch.kakao_alimtalk_consent = profile.consent
    if (Object.keys(patch).length && data.user) await supabase.from('profiles').update(patch).eq('id', data.user.id)
    await qc.invalidateQueries({ queryKey: ['profile'] })
    return { ok: true }
  }
  const fnUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/naver-auth`
  const signInWithNaver: Ctx['signInWithNaver'] = async (opts) => {
    try { if (opts?.consent !== undefined) sessionStorage.setItem('sansa:pending-profile', JSON.stringify({ consent: opts.consent })) } catch { /* ignore */ }
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY }
      if (opts?.link) {
        const { data } = await supabase.auth.getSession()
        if (!data.session) return fail('AUTH_REQUIRED')
        headers.Authorization = `Bearer ${data.session.access_token}`
      }
      const res = await fetch(fnUrl, { method: 'POST', headers, body: JSON.stringify({ return_to: opts?.returnTo ?? '/', link: !!opts?.link }) })
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (body.error === 'not_configured') return fail('NAVER_NOT_CONFIGURED')
      if (!res.ok || !body.url) return fail(body.error ?? 'NAVER_ERROR')
      window.location.assign(body.url)
      return { ok: true }
    } catch (e) { return fail(e) }
  }
  const completeNaver: Ctx['completeNaver'] = async (tokenHash) => {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })
    if (error) return fail(error)
    await qc.invalidateQueries({ queryKey: ['profile'] })
    return { ok: true }
  }
  const linkProvider: Ctx['linkProvider'] = async (provider, returnTo) => {
    const { error } = await supabase.auth.linkIdentity({ provider, options: { redirectTo: window.location.origin + (returnTo ?? '/more') + '?linked=' + provider } })
    return error ? fail(error) : { ok: true }
  }
  const startPhoneLink: Ctx['startPhoneLink'] = async (phone) => {
    const { error } = await supabase.auth.updateUser({ phone: toE164(phone) })
    return error ? fail(error) : { ok: true }
  }
  const verifyPhoneLink: Ctx['verifyPhoneLink'] = async (phone, otp) => {
    const { error } = await supabase.auth.verifyOtp({ phone: toE164(phone), token: otp, type: 'phone_change' })
    if (error) return fail(error)
    await Promise.all([supabase.auth.refreshSession(), qc.invalidateQueries({ queryKey: ['profile'] })])
    return { ok: true }
  }
  const identities = useMemo(() => {
    const u = session?.user
    const providers = (u?.identities ?? []).map((i) => i.provider).filter((x) => x !== 'phone' && x !== 'email')
    return { phone: u?.phone || null, providers, naver: !!(u?.app_metadata as { naver_id?: string } | undefined)?.naver_id }
  }, [session])

  const signInWithProvider: Ctx['signInWithProvider'] = async (provider, opts) => {
    try { if (opts?.consent !== undefined) sessionStorage.setItem('sansa:pending-profile', JSON.stringify({ consent: opts.consent })) } catch { /* ignore */ }
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin + (opts?.returnTo ?? '/') } })
    return error ? fail(error) : { ok: true }
  }
  const nicknameAvailable: Ctx['nicknameAvailable'] = async (nickname) => {
    const { data, error } = await supabase.rpc('nickname_available', { nick: nickname.trim() })
    return !error && data === true
  }
  const updateNickname: Ctx['updateNickname'] = async (nickname) => {
    const n = nickname.trim()
    if (!uid) return { ok: false, error: toMessage('AUTH_REQUIRED') }
    if (n.length < 2 || n.length > 12 || n === '산사러') return { ok: false, error: toMessage('NICKNAME_INVALID') }
    const { error } = await supabase.from('profiles').update({ nickname: n }).eq('id', uid)
    if (error) return fail(error.code === '23505' ? 'NICKNAME_TAKEN' : error)
    await qc.invalidateQueries({ queryKey: ['profile'] })
    void qc.invalidateQueries({ queryKey: ['photos'] }); void qc.invalidateQueries({ queryKey: ['quotes'] })
    return { ok: true }
  }
  const logout = async () => { await supabase.auth.signOut(); qc.removeQueries({ queryKey: ['mine'] }); qc.removeQueries({ queryKey: ['profile'] }) }
  const deleteAccount: Ctx['deleteAccount'] = async () => {
    if (!uid) return fail('AUTH_REQUIRED')
    try {
      // 저장소 파일은 DB 에서 직접 지울 수 없으므로(storage.protect_delete) 내 폴더(내 id)의 사진 파일을 먼저 Storage API 로 지운다
      const { data: files } = await supabase.storage.from('photos').list(uid, { limit: 1000 })
      if (files?.length) await supabase.storage.from('photos').remove(files.map((f) => `${uid}/${f.name}`))
      await rpc('delete_my_account')
      // 서버 계정이 이미 없으므로 이 기기 세션만 지운다
      await supabase.auth.signOut({ scope: 'local' })
      qc.removeQueries({ queryKey: ['mine'] }); qc.removeQueries({ queryKey: ['profile'] })
      void qc.invalidateQueries({ queryKey: ['photos'] }); void qc.invalidateQueries({ queryKey: ['quotes'] })
      return { ok: true }
    } catch (e) { return fail(e) }
  }

  // ---- 예약 -------------------------------------------------------------
  const bookSession: Ctx['bookSession'] = async (sessionId) => {
    try {
      const booking = (await rpc('book_session', { p_session: sessionId })) as Booking
      await Promise.all([refreshMine(), qc.invalidateQueries({ queryKey: ['sessions'] })])
      return { ok: true, booking }
    } catch (e) { return fail(e) }
  }
  const cancelBooking: Ctx['cancelBooking'] = async (id) => {
    try { await rpc('cancel_booking', { p_booking: id }); await Promise.all([refreshMine(), qc.invalidateQueries({ queryKey: ['sessions'] })]); return { ok: true } } catch (e) { return fail(e) }
  }
  const bookShower: Ctx['bookShower'] = async (slotId) => {
    try { await rpc('book_shower', { p_slot: slotId }); await Promise.all([refreshMine(), qc.invalidateQueries({ queryKey: ['slots'] })]); return { ok: true } } catch (e) { return fail(e) }
  }
  const cancelShower: Ctx['cancelShower'] = async (id) => {
    try { await rpc('cancel_shower', { p_booking: id }); await Promise.all([refreshMine(), qc.invalidateQueries({ queryKey: ['slots'] })]); return { ok: true } } catch (e) { return fail(e) }
  }
  const saveParking: Ctx['saveParking'] = async (zone, car, dates) => {
    try { await rpc('upsert_parking', { p_zone: zone, p_car: car.trim(), p_dates: dates }); await refreshMine(); return { ok: true } } catch (e) { return fail(e) }
  }

  // ---- 사진 -------------------------------------------------------------
  const toggleLike: Ctx['toggleLike'] = async (photoId) => {
    // 낙관적 갱신
    const liked = mineQ.data?.likedIds.has(photoId) ?? false
    qc.setQueryData(['photos'], (old: Photo[] | undefined) => old?.map((p) => (p.id === photoId ? { ...p, likes_count: p.likes_count + (liked ? -1 : 1) } : p)))
    qc.setQueryData(['mine', uid], (old: typeof mineQ.data) => old && { ...old, likedIds: new Set(liked ? [...old.likedIds].filter((x) => x !== photoId) : [...old.likedIds, photoId]) })
    try { await rpc('toggle_like', { p_photo: photoId }); return { ok: true } }
    catch (e) { await Promise.all([qc.invalidateQueries({ queryKey: ['photos'] }), refreshMine()]); return fail(e) }
  }
  const uploadPhoto: Ctx['uploadPhoto'] = async (raw, spot) => {
    if (!uid) return fail('AUTH_REQUIRED')
    const file = await shrinkImage(raw)
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
    const path = `${uid}/${Date.now()}.${ext}`
    const up = await supabase.storage.from('photos').upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false })
    if (up.error) return fail(up.error)
    const { data, error } = await supabase.from('photos').insert({ user_id: uid, spot_tag: spot, storage_path: path }).select('*').single()
    if (error) return fail(error)
    // 서버 응답을 기다리지 않고 목록 맨 앞에 바로 끼워 넣는다 (이후 refetch 로 정합)
    const mine: Photo = { ...(data as Omit<Photo, 'url' | 'nickname'>), nickname: profileQ.data?.nickname ?? '산사러', url: photoUrl(path) }
    qc.setQueryData<Photo[]>(['photos'], (prev) => [mine, ...(prev ?? []).filter((p) => p.id !== mine.id)])
    void qc.invalidateQueries({ queryKey: ['photos'] })
    return { ok: true }
  }

  // ---- 기타 -------------------------------------------------------------
  const setConsent: Ctx['setConsent'] = async (v) => {
    if (!uid) return fail('AUTH_REQUIRED')
    const { error } = await supabase.from('profiles').update({ kakao_alimtalk_consent: v }).eq('id', uid)
    if (error) return fail(error)
    await qc.invalidateQueries({ queryKey: ['profile', uid] })
    return { ok: true }
  }
  const enterLuckyDraw: Ctx['enterLuckyDraw'] = async () => {
    try { await rpc('enter_lucky_draw'); await refreshMine(); return { ok: true } } catch (e) { return fail(e) }
  }

  const value = useMemo<Ctx>(() => ({
    // ready: 세션 확인이 끝났고, 로그인 상태라면 프로필까지 한 번 받은 뒤 — 그 전에 화면이 '비로그인'으로 오판해 /login 으로 튕기지 않게
    ready: ready && (!uid || profileQ.isFetched), user: uid ? profileQ.data ?? null : null, sendOtp, verifyOtp, logout, deleteAccount, updateNickname, nicknameAvailable, signInWithProvider, signInWithNaver, completeNaver, linkProvider, startPhoneLink, verifyPhoneLink, identities,
    programs: programsQ.data ?? [], sessions: sessionsQ.data ?? [], bookings: mineQ.data?.bookings ?? [], bookSession, cancelBooking,
    slots: slotsQ.data ?? [], showerBookings: mineQ.data?.showerBookings ?? [], bookShower, cancelShower,
    parking: mineQ.data?.parking ?? null, saveParking,
    photos, likedIds: mineQ.data?.likedIds ?? new Set(), toggleLike, uploadPhoto,
    notifications: notiQ.data ?? [], banners: bannersQ.data ?? [],
    consent: profileQ.data?.kakao_alimtalk_consent ?? false, setConsent,
    luckyEntered: mineQ.data?.luckyEntered ?? false, enterLuckyDraw,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ready, uid, identities, profileQ.data, profileQ.isFetched, programsQ.data, sessionsQ.data, slotsQ.data, notiQ.data, bannersQ.data, photos, mineQ.data])

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}

import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/ui/Icon'
import SponsorStrip from '../components/home/SponsorStrip'
import NotifyFab from '../components/home/NotifyFab'
import { EVENT_POSTPONED, POSTPONED_LABEL, PROGRAM_BOOKING_LABEL, programBookingOpen } from '../data/constants'

// 기획의도 · WHY SANSA CAMP — 운영팀 기획 페이지(PDF)를 9조각 이미지로. 마지막 CTA·주최/후원은 앱에서 직접 그린다(링크·최신 목록 반영).
const PARTS = Array.from({ length: 9 }, (_, i) => `/about/p${i + 1}.jpg`)

export default function About() {
  const nav = useNavigate()
  return (
    <div className="min-h-dvh bg-white">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-white/95 px-3 pb-2.5 pt-[calc(env(safe-area-inset-top)+10px)] backdrop-blur">
        <button type="button" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로" className="p-2"><Icon name="back" /></button>
        <p className="text-[15px] font-extrabold">기획의도 · WHY SANSA CAMP</p>
        <span className="w-10" />
      </header>
      {EVENT_POSTPONED ? <PostponedAbout /> : (
      <div className="mx-auto max-w-[430px]">
        {PARTS.map((src, i) => (
          <img key={src} src={src} alt={i === 0 ? '2026 산사캠프 with 쌍계사 — 쉬러 갔다가 더 지쳐서 돌아온 적, 있나요? 비우러 와서, 채워 가는 2박 3일' : ''} width={1109} height={1479} loading={i < 2 ? 'eager' : 'lazy'} decoding="async" draggable={false} className="block h-auto w-full" />
        ))}

        {/* 마무리 CTA — 이미지 대신 실제 버튼 */}
        <section className="bg-sky px-5 pb-10 pt-12 text-center text-ink">
          <h2 className="text-[30px] font-extrabold leading-[1.2]">비우러 와서,<br />채워 가세요</h2>
          <p className="tnum mt-5 text-[14px] font-bold">2026. 11. 6(금) 14:00 – 11. 8(일) 11:00</p>
          <p className="mt-1 text-[13.5px] font-semibold text-ink/80">하동 쌍계사 일원 · 700명 한정</p>
          <Link to="/reserve?tab=program" className="mt-7 inline-flex items-center justify-center rounded-full bg-ember px-8 py-3.5 text-[15px] font-extrabold text-white shadow-[0_8px_20px_rgba(240,85,42,0.35)] transition active:scale-[0.97]">{programBookingOpen() ? '프로그램 사전예약하기' : '프로그램 미리 보기'}</Link>
          {!programBookingOpen() && <p className="mt-3 text-[12.5px] font-bold text-ink/75">프로그램 예약은 {PROGRAM_BOOKING_LABEL}부터 가능합니다</p>}
        </section>
        <div className="pb-[calc(env(safe-area-inset-bottom)+24px)]"><SponsorStrip /></div>
      </div>
      )}
    </div>
  )
}

// 연기 중(2027년 봄, 장소 미정): 기획 이미지 9장은 2026년 일정·장소가 박혀 있어 숨기고, 기획의도만 글로 보여 준다.
// 새 일정이 정해지면 EVENT_POSTPONED=false 로 되돌리고 이미지를 새로 만든다.
function PostponedAbout() {
  return (
    <div className="mx-auto max-w-[430px]">
      <section className="bg-sky px-6 pb-10 pt-10 text-ink">
        <h1 className="text-[30px] font-extrabold leading-[1.25]">쉬러 갔다가<br />더 지쳐서 돌아온 적,<br />있나요?</h1>
        <p className="mt-5 text-[15px] font-bold leading-relaxed">산사캠프는 그 질문에서 시작했습니다. 산사의 시간표를 빌려 살아보는 캠프. 비우러 와서, 채워 가는 곳입니다.</p>
      </section>
      <section className="px-6 pt-10">
        <p className="text-[13px] font-extrabold text-deep">01 · 기획의도</p>
        <h2 className="mt-2 text-[22px] font-extrabold leading-snug">캠핑 페스티벌과 템플스테이,<br />그 사이의 빈자리</h2>
        <p className="mt-4 text-[14.5px] leading-relaxed text-ink/80">요즘 우리의 쉼은 둘 중 하나였습니다. 음악과 사람과 소비로 가득 찬 <b>캠핑 페스티벌</b>, 아니면 조용하지만 처음 가기엔 문턱이 높게 느껴지는 <b>템플스테이</b>. 산사캠프는 절에서 캠핑하며 하룻밤 쉬어 가는, 가장 조용한 페스티벌입니다.</p>
      </section>
      <section className="px-6 pt-10">
        <p className="text-[13px] font-extrabold text-deep">02 · 비움과 채움</p>
        <h2 className="mt-2 text-[22px] font-extrabold leading-snug">하루를 둘로 나누었습니다</h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-tile bg-sun p-4"><p className="text-[12px] font-extrabold">DAY · 낮</p><p className="mt-1 text-[17px] font-extrabold">채우는 시간</p><p className="mt-1.5 text-[13px] leading-relaxed text-ink/75">마음껏 걷고 만나고 웃는 시간</p></div>
          <div className="rounded-tile bg-ink p-4 text-white"><p className="text-[12px] font-extrabold text-white/70">NIGHT · 밤</p><p className="mt-1 text-[17px] font-extrabold">비우는 시간</p><p className="mt-1.5 text-[13px] leading-relaxed text-white/75">21시부터 고요의 시간</p></div>
        </div>
      </section>
      <section className="mt-12 bg-sky px-5 pb-10 pt-10 text-center text-ink">
        <h2 className="text-[28px] font-extrabold leading-[1.2]">비우러 와서,<br />채워 가세요</h2>
        <p className="mt-5 text-[14px] font-bold">{POSTPONED_LABEL}</p>
        <p className="mt-1 text-[13px] font-semibold text-ink/75">새 일정과 장소는 앱 알림으로 가장 먼저 알려드려요</p>
        <div className="mt-6 flex justify-center"><NotifyFab inline /></div>
      </section>
      <div className="pb-[calc(env(safe-area-inset-bottom)+24px)]"><SponsorStrip /></div>
    </div>
  )
}

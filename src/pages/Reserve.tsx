import { useSearchParams } from 'react-router-dom'
import PageHeader from '../components/layout/PageHeader'
import { Segmented, Toast } from '../components/ui'
import { LanternGlyph } from '../components/illust'
import ProgramList from '../components/reserve/ProgramList'
import ShowerGrid from '../components/reserve/ShowerGrid'
import ParkingForm from '../components/reserve/ParkingForm'
import CampSites from '../components/reserve/CampSites'
import { useToast } from '../hooks/useToast'
import { KakaoChatLine } from '../components/KakaoChat'
import NotifyFab from '../components/home/NotifyFab'
import { useApp } from '../data/AppProvider'
import { EVENT_POSTPONED, POSTPONED_LABEL } from '../data/constants'

type Tab = 'program' | 'camp' | 'shower' | 'parking'

export default function Reserve() {
  const [sp, setSp] = useSearchParams()
  const raw = sp.get('tab')
  const tab: Tab = raw === 'shower' || raw === 'parking' || raw === 'camp' ? raw : 'program'
  const { msg, show } = useToast()
  const { user } = useApp()
  // 연기 중에는 옛 날짜(11.6~8)·옛 장소 프로그램을 숨기고 안내만 보여 준다. 관리자는 점검용으로 그대로 본다
  if (EVENT_POSTPONED && !user?.is_admin) return (
    <>
      <PageHeader eyebrow="100% 사전예약" title="예약" glyph={<LanternGlyph className="w-9" />} />
      <div className="px-5 pb-6">
        <section className="rounded-tile bg-mint px-5 py-8 text-center">
          <p className="text-[13px] font-extrabold text-deep">{POSTPONED_LABEL}</p>
          <h2 className="mt-2 text-[21px] font-extrabold leading-snug">예약은 새 일정이<br />정해지면 열려요</h2>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink/75">프로그램·캠핑 사이트·샤워실·주차 예약은<br />일정과 장소가 확정되면 이곳에서 시작합니다.</p>
          <div className="mt-6 flex justify-center"><NotifyFab inline /></div>
        </section>
        <KakaoChatLine text="궁금한 점이 있나요?" />
      </div>
    </>
  )
  return (
    <>
      <PageHeader eyebrow="100% 사전예약" title="예약" glyph={<LanternGlyph className="w-9" />}>
        <Segmented<Tab> value={tab} onChange={(v) => setSp({ tab: v }, { replace: true })} options={[{ value: 'program', label: '프로그램' }, { value: 'camp', label: '캠핑 사이트' }, { value: 'shower', label: '샤워실' }, { value: 'parking', label: '주차장' }]} />
      </PageHeader>
      <div className="px-5 pb-6">
        {tab === 'program' && <ProgramList toast={show} />}
        {tab === 'camp' && <CampSites toast={show} />}
        {tab === 'shower' && <ShowerGrid toast={show} />}
        {tab === 'parking' && <ParkingForm toast={show} />}
        <KakaoChatLine />
      </div>
      <Toast msg={msg} />
    </>
  )
}

import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useApp } from '../../data/AppProvider'
import { syncPush } from '../../lib/push'
import { useMyNotifications } from '../../data/myNotifications'
import Icon from '../ui/Icon'
import { NicknamePrompt } from '../NicknameSheet'
import TITLES from '../../data/pageTitles.json'

const tabs = [
  { to: '/', label: '홈', icon: 'home' },
  { to: '/reserve', label: '예약', icon: 'calendar' },
  { to: '/photo', label: '포토', icon: 'camera' },
  { to: '/notifications', label: '알림', icon: 'bell' },
  { to: '/more', label: '더보기', icon: 'menu' },
]

export default function AppShell() {
  const { pathname } = useLocation()
  const { user } = useApp()
  // 화면을 옮길 때 브라우저 제목도 바꾼다 (정적 HTML 제목과 같은 문구)
  useEffect(() => {
    const t = (TITLES as Record<string, string>)[pathname] ?? TITLES['/']
    document.title = t
  }, [pathname])
  // 알림을 켠 기기는 로그인 계정이 바뀌면 그 계정에 다시 묶는다 (예약 리마인드 대상)
  useEffect(() => { void syncPush() }, [user?.id])
  // 내 사진 댓글 등 '내 소식'에 안 읽은 게 있으면 알림 탭에 빨간 점
  const { unread } = useMyNotifications({ subscribe: true })
  const hideTabs = pathname === '/login' || pathname.startsWith('/admin') || pathname === '/privacy' || pathname === '/terms' || pathname === '/delete-account' || pathname.startsWith('/sponsor/') || pathname === '/about' || pathname === '/go'
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[430px] overflow-x-clip bg-white">
      <main className={hideTabs ? '' : 'pb-[calc(76px+env(safe-area-inset-bottom))]'}>
        <Outlet />
      </main>
      <NicknamePrompt />
      {!hideTabs && (
        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] border-t hairline bg-white pb-[env(safe-area-inset-bottom)]" aria-label="하단 탭">
          <ul className="flex">
            {tabs.map((t) => (
              <li key={t.to} className="flex-1">
                <NavLink to={t.to} end={t.to === '/'} className={({ isActive }) => `flex flex-col items-center gap-1 pb-2 pt-2.5 text-[12px] font-bold transition ${isActive ? 'text-deep' : 'text-gray-500'}`}>
                  {({ isActive }) => (<><span className="relative"><Icon name={t.icon} size={24} fill={isActive} />{t.to === '/notifications' && unread > 0 && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#FF3B30]" aria-label={`새 소식 ${unread}개`} />}</span>{t.label}</>)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  )
}

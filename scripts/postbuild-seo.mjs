// 빌드 후 라우트별 정적 HTML(dist/<route>/index.html)을 만든다.
// 네이버 검색로봇처럼 JS를 실행하지 않는 크롤러가 페이지별 제목·설명·본문을 읽게 하기 위함.
// 사용자 화면은 React가 #root를 덮어쓰므로 그대로다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const SITE = 'https://sansacamp.com'
const base = readFileSync('dist/index.html', 'utf8')
// 화면 제목은 앱(AppShell)과 같은 파일을 쓴다
const TITLES = JSON.parse(readFileSync('src/data/pageTitles.json', 'utf8'))

const PAGES = [
  {
    route: 'about',
    title: TITLES['/about'],
    description: '가장 조용한 페스티벌, 산사캠프의 기획의도. 절에서 캠핑하며 하룻밤 쉬어 가는, 산사의 시간표로 마음을 쉬어 가는 힐링캠프를 소개합니다. 제1회 산사캠프는 2027년 봄으로 일정을 옮겼습니다.',
    event: true,
    body: `<h1>산사캠프 기획의도 · WHY SANSA CAMP</h1>
      <p>산사캠프는 절에서 캠핑하며 하룻밤 쉬어 가는, 가장 조용한 페스티벌입니다. 산사의 시간표를 빌려 살아 봅니다. 제1회 산사캠프는 2027년 봄으로 일정을 옮겼으며, 새 일정과 장소는 앱에서 가장 먼저 알려드립니다.</p>
      <p>종교 행사가 아닌 누구나 참여하는 힐링 체험 캠프로, 싱잉볼 사운드 명상과 요가, 차한잔에 쉼을 담고(108선다 차명상), 스님과의 대화를 통해 일상의 소음을 잠시 내려놓습니다. 혼자 와도, 반려견과 함께 와도 좋습니다.</p>`,
  },
  {
    route: 'reserve',
    title: TITLES['/reserve'],
    description: '산사캠프 참가자를 위한 프로그램 사전예약, 샤워부스 시간대 예약, 주차 사전등록 안내. 예약은 2027년 봄 새 일정과 장소가 정해지면 열립니다.',
    event: true,
    body: `<h1>산사캠프 예약 안내</h1>
      <p>산사캠프 참가자는 앱에서 프로그램 사전예약, 샤워부스 시간대 예약, 주차 사전등록을 할 수 있습니다.</p>
      <ul>
        <li>프로그램: 싱잉볼 사운드 명상, 요가, 선명상, 차명상 등 · 새 일정이 정해지면 예약이 열립니다</li>
        <li>샤워부스: 30분 단위 시간대 예약</li>
        <li>주차: 사전등록제(1팀 1대) · 미등록 차량 진입 불가</li>
      </ul>
      <p>숙박(한옥 방사, 캠핑존) 예매는 네이버 스마트스토어(아이룬 엔터프라이즈)에서 할 수 있습니다.</p>`,
  },
  {
    route: 'terms',
    title: TITLES['/terms'],
    description: '산사캠프 앱과 행사 참가에 관한 이용약관입니다. 예약, 샤워부스·주차 이용 규칙과 행사장 안전 수칙을 안내합니다.',
    event: false,
    body: `<h1>산사캠프 이용약관</h1>
      <p>산사캠프(주최 주식회사 아이룬, 산사캠프 사무국) 앱과 행사 참가에 관한 이용약관입니다. 프로그램·샤워부스·주차 예약과 행사장 이용 규칙을 담고 있습니다.</p>`,
  },
  {
    route: 'privacy',
    title: TITLES['/privacy'],
    description: '산사캠프 앱의 개인정보처리방침입니다. 수집하는 개인정보 항목, 이용 목적, 보관 기간과 이용자의 권리를 안내합니다.',
    event: false,
    body: `<h1>산사캠프 개인정보처리방침</h1>
      <p>주식회사 아이룬(산사캠프 사무국)이 산사캠프 앱에서 수집하는 개인정보 항목과 이용 목적, 보관 기간, 이용자의 권리를 안내합니다.</p>`,
  },
  {
    route: 'delete-account',
    title: TITLES['/delete-account'],
    description: '산사캠프 계정 삭제 안내. 앱의 더보기 → 회원 탈퇴에서 계정과 예약·사진 등 모든 기록을 직접 삭제하거나 info@airoon.kr로 삭제를 요청할 수 있습니다.',
    event: false,
    body: `<h1>산사캠프 계정 삭제 안내</h1>
      <p>산사캠프 앱(또는 sansacamp.com)에 로그인한 뒤 더보기 → 계정 연결 아래 회원 탈퇴를 누르면 계정과 예약 내역, 올린 사진, 좋아요·댓글, 알림 설정이 바로 삭제됩니다.</p>
      <p>앱을 쓸 수 없으면 info@airoon.kr로 가입하신 휴대폰 번호 또는 로그인 계정과 닉네임을 적어 삭제를 요청해 주세요.</p>`,
  },
  {
    route: 'photo',
    title: TITLES['/photo'],
    description: '산사캠프 참가자들이 행사장에서 올리는 실시간 현장 사진. 산사의 풍경을 모아 봅니다.',
    event: false,
    body: `<h1>산사캠프 포토 · 실시간 현장 사진</h1>
      <p>산사캠프 참가자가 행사장에서 직접 찍어 올린 사진을 실시간으로 모아 보여 줍니다. 마음에 드는 사진에 좋아요와 댓글을 남길 수 있습니다.</p>`,
  },
  {
    route: 'notifications',
    title: TITLES['/notifications'],
    description: '산사캠프 운영 공지와 예약 알림. 우천·장소 변경 같은 공지와 예약한 프로그램 시작 전 알림을 한곳에서 확인합니다.',
    event: false,
    body: `<h1>산사캠프 알림</h1>
      <p>산사캠프 운영 공지와 내 예약 알림을 한곳에서 확인합니다. 휴대폰 알림을 켜 두면 공지와 프로그램 시작 10분 전 알림을 바로 받을 수 있습니다.</p>`,
  },
  {
    route: 'more',
    title: TITLES['/more'],
    description: '산사캠프 문의(카카오톡·네이버 톡톡), 인스타그램·유튜브·틱톡 SNS, 계정 연결과 회원 탈퇴, 후원사 안내.',
    event: false,
    body: `<h1>산사캠프 더보기</h1>
      <p>카카오톡과 네이버 톡톡으로 문의할 수 있고, 산사캠프 SNS(인스타그램·유튜브·틱톡)와 후원사 정보, 계정 연결과 회원 탈퇴 메뉴가 있습니다.</p>`,
  }
]

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

function replaceOnce(html, re, value, label) {
  if (!re.test(html)) throw new Error(`postbuild-seo: ${label} not found in dist/index.html`)
  return html.replace(re, value)
}

for (const p of PAGES) {
  const url = `${SITE}/${p.route}`
  let html = base
  html = replaceOnce(html, /<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`, 'title')
  html = replaceOnce(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(p.description)}" />`, 'description')
  html = replaceOnce(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`, 'canonical')
  html = replaceOnce(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(p.title)}" />`, 'og:title')
  html = replaceOnce(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(p.description)}" />`, 'og:description')
  html = replaceOnce(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`, 'og:url')
  html = replaceOnce(html, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(p.title)}" />`, 'twitter:title')
  html = replaceOnce(html, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(p.description)}" />`, 'twitter:description')
  if (!p.event) html = replaceOnce(html, /\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '', 'ld+json')
  html = replaceOnce(html, /<main class="seo-intro">[\s\S]*?<\/main>/, `<main class="seo-intro">
      ${p.body}
      <p><a href="/">산사캠프 홈</a> · <a href="/about">기획의도</a> · <a href="/reserve">예약 안내</a></p>
    </main>`, 'seo-intro')
  mkdirSync(`dist/${p.route}`, { recursive: true })
  writeFileSync(`dist/${p.route}/index.html`, html)
  console.log(`postbuild-seo: dist/${p.route}/index.html`)
}

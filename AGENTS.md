# AGENTS.md — '나의 책장' 프로젝트 안내 (AI 코딩 도우미용)

> 이 파일은 Jules, Claude Code, Codex 같은 AI 코딩 도우미가 이 저장소에서 일하기 전에 읽는 안내서예요.
> 사람용 안내서는 `안내서/` 폴더에 있어요.

## 0. 요청자와 일하는 방식
- 요청자는 **웹 개발을 모르는 학교 선생님**이에요. 질문·계획·설명은 **쉬운 한국어**로, 전문 용어 없이 해 주세요.
- 요청자는 코드를 읽지 않고, **변경 제안(Pull Request) 설명**과 **넷리파이 미리보기 화면**만 보고 합칠지 결정해요. 그러니:
  - 한 번에 **요청받은 것만** 바꾸고, 관련 없는 줄 바꿈·정렬·이름 바꾸기를 하지 마세요.
  - 변경 제안 설명은 아래 형식의 쉬운 한국어로 써 주세요.
    ```
    ## 무엇이 바뀌었나요
    (1~3줄)
    ## 확인하는 법
    넷리파이 미리보기(Deploy Preview) 주소에서: 1) ... 2) ...
    ## 구글 시트 프로그램(Code.gs)
    바뀌지 않았어요.  ← 또는 바뀌었다면 "다시 붙여 넣고 새 버전으로 배포해야 해요" + 클릭 순서
    ```
- `apps-script/Code.gs`를 바꿨다면, 요청자가 **구글 Apps Script에 직접 붙여 넣고 '배포 관리 → ✏️ → 새 버전 → 배포'** 를 해야 반영된다는 사실을 설명 맨 위에 눈에 띄게 적어 주세요. (GitHub와 자동으로 이어져 있지 않아요)
- 가능하면 헤드리스 브라우저(Playwright 등)로 `index.html`을 열어 **콘솔 오류가 없는지**, 바꾼 화면이 데스크톱(1440px)·휴대폰(390px)에서 깨지지 않는지 확인해 주세요.

## 1. 프로젝트 한 줄 요약
중학생 독서 기록 웹사이트. **빌드 도구·프레임워크·서버 없이** `index.html` 한 파일(HTML+CSS+바닐라 JS)과 그림 파일로 동작. 정적 호스팅(Netlify 등)에 올려 씀. 학생 기록은 구글 Apps Script 웹 앱(`Code.gs`)을 통해 구글 시트에 저장.

## 2. 저장소 구성 (이름·위치 변경 금지)
```
index.html             모든 화면·스타일·동작 (넷리파이가 저장소 맨 위를 그대로 사이트로 올림, 빌드 없음)
room.webp              첫 화면 3D 도서실 그림 (1600×1600, 좌표계는 1024×1024 기준)
room/<key>.webp        물건 누끼 (마우스 올리면 움직이는 조각)
room/<key>-under.webp  물건을 지운 빈 바닥/벽 조각 (누끼가 움직일 때 밑에 깔림)
demo/<ISBN>.jpg       예시 책 표지, demo/<ISBN>-spine.jpg 예시 책 책등 (알라딘에서 받음, demoBooks()가 씀)
apps-script/Code.gs    Apps Script (구글 시트 저장소) — 구글에 수동으로 붙여 넣어 배포
안내서/                 사람용 안내서 (설정·고치는 법·요청문)
README.md              기능 설명 (개발자용)
AGENTS.md              이 파일
.github/teacher/build.py  선생님용 묶음 만들기 (master에 올라오면 Actions가 실행 → Releases의 teacher-latest에 zip을 새로 올림)
```
`<key>` = shelf, now, wish, year, quote, cal, ledger, add

## 3. index.html 구조 (위에서부터)
1. **`<script>` 학교 설정** — 파일 맨 위. `var 학교설정 = { 학교이름, 구글시트주소, 국립중앙도서관인증키 }`. 요청자가 GitHub 웹 편집기로 직접 고치는 곳. **형태·이름·위치·값을 바꾸지 말 것.**
2. **`<style>`** — 맨 위 `:root` 디자인 토큰 → 컴포넌트. 화면 순서대로 주석 구획.
3. **`<body>`**
   - `#stage` 첫 화면: `.stage-top`(학교 이름 `#libName`, 제목 `#pageTitle`, 열람증 `.ticket`, 설정 `#settingsBtn`) + `#room`(3D 방) + `.hint`
   - `#pages` 각 페이지: `.page-bar`(뒤로 `#backBtn`, 페이지 이름, 이전/다음) + `section.page[data-page="..."]`
   - 대화상자: `#editDlg`(책 꽂기/고치기), `#viewDlg`(기록 보기), `#setDlg`(설정·백업), `#loginDlg`(학번 로그인)
   - `#banner`(아래쪽 알림), `#printList`(인쇄용)
4. **`<script>`**
   - `CONFIG` — 장르(`genres`: id, name, code=KDC, color), 상태(`statuses`), 목표 기본값, 학교설정에서 읽어 온 `schoolName`/`apiKeys`/`sheetUrl`
   - 상태 객체: `state = { profile: {name, klass, goal}, books: [] }`, 화면 상태 `ui`, 편집 중 `editing`
   - 저장: `load()`, `save()` — 시트 모드(`cloud.on`)면 `save()`가 `queuePush()`로 1초 뒤 시트 저장. 기기 모드면 localStorage(`STORAGE_KEY = "reading-shelf-v1"`)
   - 시트 연동: `callSheet()`, `loginSubmit()`, `startCloud()`, `pushCloud()`, `cloudPayload()`, `logoutCloud()`, `syncText()`
   - 그리기: `render()`가 전부 호출 → `renderRoom/Shelf/Reader/Year/Now/Wish/Quote/Cal/Ledger/Print`
   - 책 검색: `searchBooks()` → `fromYes24()`(시트 모드일 때 `callSheet({action:"search"})`로 Code.gs가 대신 물어봄), `fromNlk()`(국립중앙도서관 seoji). ISBN으로 합침. `canSearch()`로 검색 가능 여부
   - 책 편집: `openEdit()`, `openView()`, 설정: `openSettings()`
   - 3D 방: `ROOM_SPOTS`(물건 이름·설명, 휴대폰 이름표 `short`·위치 `m`), `ROOM_SHAPES`(클릭 영역 다각형), `ROOM_PARTS`(누끼 위치 `[x,y,w,h, underX,underY,underW,underH]`), `ROOM_FX`(물건별 움직임) — 좌표는 1024×1024 기준
   - 화면 이동: `PAGE_ORDER = ["shelf","now","wish","year","quote","cal","ledger"]`, 주소 끝 `#shelf` 등. `goTo()`, `showPage()`(방에서 물건 쪽으로 확대하며 이동), `showRoom()`, 브라우저 뒤로 가기·Esc 지원
   - 클릭 처리: `document`에 이벤트 위임. `data-go`, `data-sel`, `data-edit`, `data-view`, `data-add`, `data-filter` 등 data 속성으로 동작
   - `demoBooks()` — 예시 책 (`demo: true`, 시트 목록에서 제외)

## 4. 책 데이터 (한 권)
```js
{ id, title, author, publisher, isbn, kdc, genre /* CONFIG.genres의 id */,
  status: "done" | "reading" | "wish",
  pages, currentPage, startDate: "2026-03-02", endDate, rating /* 0~5 */,
  oneLine, quote, thoughts,
  cover /* 도서관 표지 URL 또는 "data:image/..." 내 사진, 없으면 자동 표지 */,
  spine /* 책등 그림 주소. 있으면 책장에 진짜 책등(너비 = 높이 × 그림 비율, 찌그러뜨리지 않음), 없거나 ""면 자동 책등. 비율 > 0.3이면 '그림 없음' 표시로 보고 자동 책등. 표지를 바꾸면 "" 로 비움 */,
  link /* 예스24 상품 페이지 주소 (예스24에서 고른 책만). 기록 보기 창에 '예스24에서 보기'로 나옴. yes24.com https 주소만 링크로 씀 */,
  createdAt, demo }
```
- **기존 항목 이름을 바꾸거나 지우지 말 것.** 새 항목 추가는 OK(없을 때의 기본값 처리 필수).
- `STORAGE_KEY`, `SESSION_KEY`, `data.version` 값을 바꾸지 말 것 (기존 기록이 안 보이게 됨).

## 5. 구글 시트 연동 (Code.gs) 약속
- 요청: `fetch(sheetUrl, { method: "POST", body: JSON.stringify({...}) })` — **Content-Type 헤더를 넣지 말 것**(CORS 사전 요청이 생겨 구글이 막음).
- 동작(`action`): `login {id, pin}` → `{ok, token, data, created, reset, savedAt}` / `resume {id, token}` / `save {id, token, data, summary, list}` / `logout` / `search {id, token, q}` → `{ok, list:[{title, author, publisher, year, isbn, pages, cover, spine, link, kind}]}` (예스24, 성인 도서 제외).
- 실패 응답 `error`: `bad_id`, `bad_pin`, `wrong_pin`(+`left`), `locked`(+`minutes`), `no_student`, `expired`, `busy`, `server`, `bad_request`, `no_key`(예스24 키 없음 → 사이트는 조용히 예스24를 끔), `search_fail`.
- **예스24 인증키는 스크립트 속성 `YES24_API_KEY`에만.** index.html·Code.gs·저장소 어디에도 키를 적지 말 것. 약관상 출처 표시(아래쪽 '책 정보 · 예스24', 기록 보기의 '예스24에서 보기')를 지우지 말 것.
- 시트 탭: **학생**(요약 한 줄/학생), **책 목록**(한 줄/책, 저장 때마다 그 학생 줄을 다시 씀), **원본**(A 학번, B 비밀번호 해시, C 소금, D 토큰, E 토큰 만료, F 마지막 저장, G~ 기록 JSON을 4만 자씩 나눠 `|` 접두어로 저장).
- 비밀번호는 소금+SHA-256 300회 해시. 5번 틀리면 10분 잠금(CacheService). 쓰기는 LockService로 순서대로.
- 사용자 입력을 시트에 쓸 때 `safe()`로 `= + - @` 시작 글자를 무력화(수식 주입 방지). **새 칸을 추가할 때도 반드시 `safe()`를 거칠 것.**
- **`Code.gs`는 되도록 고치지 말 것 (요청자가 정한 원칙).** 학교 시트·포트폴리오 시트 등 배포된 곳마다 손으로 다시 붙여 넣어야 해서 번거로움. 새 기능은 먼저 `index.html`만으로 할 방법을 찾고, 기존 동작(`login/resume/save/logout/search`)과 `data` JSON(새 항목 추가는 자유)으로 해결할 것. 꼭 필요할 때만 고치고, 왜 필요한지 먼저 묻기.
- `Code.gs`를 고치면 요청자는 **배포 관리 → 새 버전**으로 다시 배포해야 함 → 답에 이 안내를 꼭 포함.
- 시트 모드가 아닐 때(`학교설정.구글시트주소` 빈칸)도 사이트는 기기 저장으로 동작해야 함.

## 6. 디자인 규칙 (요청자가 정한 것 — 반드시 지킬 것)
- **색:** 미색 배경(`--color-bg: #f6f4f0`, 채도 낮게) + **검정** + **연하고 모던한 브라운**(`--color-accent: #7a5236`)만. **다른 포인트 색(파랑·초록·보라 등) 추가 금지.** 진한 월넛 브라운 금지. 미색 채도를 올리지 말 것.
- **색은 토큰으로만:** `:root`의 `--color-*`, `--space-*`, `--radius-*`, `--shadow-*`, `--ease` 변수를 사용. 새 색이 꼭 필요하면 `:root`에 역할 이름으로 추가.
- **글꼴:** 제목·본문 `Pretendard`(`--font-display`, `--font-body`), 마음에 남은 문장만 `Gowun Batang`(`--font-quote`), 숫자·청구기호 `IBM Plex Mono`(`--font-mono`). 새 글꼴 추가 금지.
- **카드·버튼:** **테두리선 없이 아주 옅은 그림자**(`--shadow-soft`). 진한 그림자·두꺼운 테두리 금지.
- **분위기:** 모던하고 아기자기. **직선과 곡선을 섞기**(전부 둥글게 하지 말 것). **식물·화분 그림/아이콘 금지.** 이모지 장식 금지.
- **움직임:** 짧고 자연스럽게(`--ease`). 과하게 흔들리거나 튀는 애니메이션 금지. `prefers-reduced-motion`이면 움직임 끔(`calm()`).
- **첫 화면:** 화면 정중앙에 3D 도서실만. 물건에 올리면 검정 알약 설명(`.tip`) + 물건별 움직임, 누르면 그쪽으로 다가가며 페이지 이동. 마우스가 없는 기기(휴대폰·태블릿)는 반투명 말풍선 이름표(`.mtip`)가 늘 떠 있고 눌러도 이동함 — 이름표끼리 겹치지 않게 `m` 위치를 정할 것.
- **휴대폰:** 모든 화면이 390px 너비에서 깨지지 않을 것. 버튼은 손가락으로 누르기 충분한 크기(44px 이상).

## 7. 반드시 지킬 것 (체크리스트)
- [ ] 외부 라이브러리·프레임워크·빌드 도구 추가 금지 (바닐라 JS만). 외부 CDN은 지금 쓰는 글꼴 두 곳만.
- [ ] 파일 맨 위 `학교설정` 블록 유지.
- [ ] 기존 데이터 항목 이름·저장 키 유지, 예전 기록과 백업 파일(.json)을 계속 불러올 수 있을 것.
- [ ] 학생이 적은 글을 화면에 넣을 때 **반드시 `esc()`** 로 감싸기 (보안).
- [ ] 비어 있음 / 불러오는 중 / 실패 상태를 모두 처리. **연결 실패를 "기록 없음"처럼 보여 주지 말 것** — "확인하지 못했어요 + 다시 시도"로.
- [ ] 화면 글은 중학생이 읽기 쉬운 존댓말(~해요).
- [ ] 키보드로도 쓸 수 있게(버튼은 `<button>`, 대화상자는 `<dialog>`), 그림에는 `alt` 또는 `aria-label`.
- [ ] 콘솔 오류 없이 동작.
- [ ] 포트폴리오 전용 코드(체험 계정 `DEMO`, 내 시트 주소)는 `.github/teacher/build.py`가 선생님용 묶음에서 지움. 이런 코드를 새로 넣거나 모양을 바꾸면 그 파일의 지우는 규칙도 맞춰 고칠 것 (남아 있으면 묶음 만들기가 멈춤).
- [ ] 파일 맨 위 '학교 설정' 값(학교 이름·시트 주소·인증키)은 요청자가 직접 넣은 값이니 바꾸지 말 것.

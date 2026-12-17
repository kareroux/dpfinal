/* Version switcher for /info. Temporary, for comparing design passes before the 12/15 review.
   Every page under /info (the live one and the snapshots in /info/v/<n>/) loads this file.
   It adds a small "설정" button in the bottom-left corner that lists every version and links to it.
   To add a version: run `python tools/snapshot_info.py <n> [commit]` and add a row to VERSIONS.
   Every change to /info gets its own small version, so any earlier state can be opened again. */
(() => {
  const VERSIONS = [
    { id: '16n', path: 'v/16n/', date: '12/15', label: '빈칸 채우기, 가운뎃점과 줄표 정리 (현재)' },
    { id: '16l', path: 'v/16l/', date: '12/15', label: '빈칸 채우기, 가운뎃점과 줄표 정리' },
    { id: '16k', path: 'v/16k/', date: '12/15', label: 'CH 03 우리 물고기 돌보기 팝업 제거' },
    { id: '16j', path: 'v/16j/', date: '12/15', label: '새 수조 화면 위 물고기 점 오버레이 제거' },
    { id: '16i', path: 'v/16i/', date: '12/15', label: 'CCTV 화면을 지금 데모 장면으로 교체, CAM 번호·장소 이름 맞춤' },
    { id: '16h', path: 'v/16h/', date: '12/15', label: '관람 안내 줄이기(수칙 4개, 표 3줄), 폐장 칸 한 줄' },
    { id: '16g', path: 'v/16g/', date: '12/15', label: '첫 화면 설명줄 빼기(캡션·연동·배너), 제목 왼쪽 정렬' },
    { id: '16f', path: 'v/16f/', date: '12/15', label: '제목 옆 작은 글씨·카메라 설명 빼기' },
    { id: '16e', path: 'v/16e/', date: '12/15', label: '수조 정보 표 빼고 CAM 01 한 화면으로' },
    { id: '16d', path: 'v/16d/', date: '12/15', label: '수조 녹화보기 창을 빼고 CAM 01을 크게' },
    { id: '16c', path: 'v/16c/', date: '12/15', label: '1280 여백·CRT 모서리 프레임·공지/캡션 한 줄 다듬기' },
    { id: '16b', path: 'v/16b/', date: '12/15', label: '1280×800 한 화면 맞춤, 뽑기 라벨·수조캠 정렬 및 2003 공지 줄 추가' },
    { id: '16a', path: 'v/16a/', date: '12/15', label: '첫 화면을 2003 수조캠·4채널·뽑기·층별안내 포털로 재구성' },
    { id: '15g', path: 'v/15g/', date: '12/15', label: '컴퓨터에서 첫 화면이 꽉 차게(확대만)' },
    { id: '15f', path: 'v/15f/', date: '12/15', label: '수조를 녹화보기로(손 따라오기는 /demo)' },
    { id: '15e', path: 'v/15e/', date: '12/15', label: 'v13으로 돌아가 스토리만 빼고 기록을 아래로' },
    { id: '15d', path: 'v/15d/', date: '12/15', label: '2001 방송국 홈 구조, 타원 사진과 입체 버튼 (거절)' },
    { id: '15c', path: 'v/15c/', date: '12/15', label: '메인 배너 슬라이드와 공지사항 칸 (거절)' },
    { id: '15b', path: 'v/15b/', date: '12/15', label: '파란 VHS 재생 첫 화면 (거절)' },
    { id: '15', path: 'v/15/', date: '12/15', label: '수조·뽑기 빼고 정보 중심, 하얀 기록 (거절)' },
    { id: '13', path: 'v/13/', date: '12/15', label: '수조와 뽑기, 방송과 순환카메라는 팝업' },
    { id: '12', path: 'v/12/', date: '12/14', label: '폐장 후 아쿠아리움, 네 코너 홈페이지' },
    { id: '11', path: 'v/11/', date: '12/14', label: '폐장 후 아쿠아리움, 수조캠 9칸' },
    { id: '10', path: 'v/10/', date: '12/13', label: '해저마을 야간 경비 홈페이지' },
    { id: '9', path: 'v/9/', date: '12/13', label: '만지면 반응하는 사본, 모바일' },
    { id: '8', path: 'v/8/', date: '12/13', label: '캐시된 지역방송 홈페이지' },
    { id: '7', path: 'v/7/', date: '12/13', label: '홈페이지 틀 + 적은 글' },
    { id: '6', path: 'v/6/', date: '12/13', label: '한 화면 한 문장' },
    { id: '5', path: 'v/5/', date: '12/13', label: '고장 난 방송 채널' },
    { id: '4', path: 'v/4/', date: '12/13', label: '종이 분양 안내문 (명조)' },
    { id: '3.1', path: 'v/3.1/', date: '12/11', label: 'SHADOWCORE + AI 이미지' },
    { id: '3', path: 'v/3/', date: '12/11', label: 'SHADOWCORE 따라 하기' },
    { id: '2', path: 'v/2/', date: '12/11', label: '쇼케이스 (보드 순서)' },
    { id: '1', path: 'v/1/', date: '12/11', label: '첫 시안 (어두운 방)' },
  ];

  const me = document.currentScript;
  const base = new URL('../', me.src);            // .../info/
  const here = location.pathname.replace(/index\.html$/, '');
  const rel = decodeURIComponent(here).slice(decodeURIComponent(new URL(base).pathname).length);
  const cur = VERSIONS.find((v) => v.path === rel) || VERSIONS[0];

  const css = `
  .vsw{position:fixed;left:10px;bottom:10px;z-index:2147483000;font:12px/1.4 ui-monospace,Consolas,'Galmuri11',monospace;color:#111}
  @media (max-width:620px){.vsw{position:relative;left:auto;bottom:auto;display:inline-block;margin:10px}}
  .vsw>button{all:unset;cursor:pointer;display:inline-flex;gap:6px;align-items:center;padding:4px 9px;background:#d4d0c8;border:2px solid;border-color:#fff #404040 #404040 #fff;box-shadow:1px 1px 0 #000}
  .vsw>button:active{border-color:#404040 #fff #fff #404040}
  .vsw .p{position:absolute;left:0;bottom:calc(100% + 6px);width:300px;max-width:calc(100vw - 20px);background:#d4d0c8;border:2px solid;border-color:#fff #404040 #404040 #fff;box-shadow:2px 2px 0 #000}
  .vsw .h{display:flex;justify-content:space-between;padding:3px 6px;background:linear-gradient(90deg,#000080,#1084d0);color:#fff}
  .vsw .h button{all:unset;cursor:pointer;padding:0 4px;background:#d4d0c8;color:#000;border:1px solid;border-color:#fff #404040 #404040 #fff;line-height:14px}
  .vsw ul{list-style:none;margin:0;padding:4px}
  .vsw a{display:grid;grid-template-columns:34px 1fr auto;gap:6px;padding:4px 6px;color:#111;text-decoration:none}
  .vsw a:hover,.vsw a:focus{background:#000080;color:#fff;outline:none}
  .vsw a[aria-current]{background:#fff;font-weight:700}
  .vsw small{opacity:.6}
  .vsw .n{padding:4px 8px 6px;font-size:11px;color:#444;border-top:1px solid #a0a0a0}
  .vsw .r{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-top:1px solid #a0a0a0}
  .vsw .r button{all:unset;cursor:pointer;padding:3px 10px;background:#d4d0c8;border:2px solid;border-color:#fff #404040 #404040 #fff}
  .vsw .r button:active{border-color:#404040 #fff #fff #404040}
  .vsw[hidden]{display:none}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const box = document.createElement('div');
  box.className = 'vsw';
  box.innerHTML = `
    <button type="button" aria-expanded="false" aria-controls="vsw-p">⚙ 설정 v${cur.id}</button>
    <div class="p" id="vsw-p" hidden>
      <div class="h"><span>버전 바꾸기</span><button type="button" aria-label="닫기">×</button></div>
      <ul>${VERSIONS.map((v) => `<li><a href="${new URL(v.path, base).href}"${v === cur ? ' aria-current="page"' : ''}><b>v${v.id}</b><span>${v.label}</span><small>${v.date}</small></a></li>`).join('')}</ul>
      <div class="r"><span>뽑기, 수조, 방명록 기록</span><button type="button" data-reset>초기화</button></div>
      <div class="n">지난 버전은 비교용으로 남겨 둔 사본입니다.</div>
    </div>`;
  const [btn, panel] = [box.querySelector('button'), box.querySelector('.p')];
  const set = (open) => { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', () => set(panel.hidden));
  box.querySelector('.h button').addEventListener('click', () => set(false));
  // reset: clears what the page remembers (lamp off after a breach, gacha pulls, name, guestbook) and reloads
  box.querySelector('[data-reset]').addEventListener('click', () => {
    try { Object.keys(localStorage).filter((k) => k.startsWith('b3.')).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
    try { Object.keys(sessionStorage).filter((k) => k.startsWith('b3.')).forEach((k) => sessionStorage.removeItem(k)); } catch (e) {}
    const u = new URL(location.href); u.searchParams.delete('b3'); location.replace(u.href);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) set(false); });
  const add = () => document.body.appendChild(box);
  document.body ? add() : addEventListener('DOMContentLoaded', add);
})();

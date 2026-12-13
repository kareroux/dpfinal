"""Preflight check for the final's pages (/info, /demo).

Runs the same checks at 4 viewports so problems that only show on the DOT monitor
or on a phone are caught before 12/15:
  - console errors and failed requests (404 etc.)
  - horizontal overflow (page wider than the screen)
  - text overlapping other text (two text boxes that intersect, neither inside the other)
  - placeholders still on the page (.tbd, .slot)
Screenshots go to tools/shots/. Usage (Git Bash, repo root):
  PYTHONIOENCODING=utf-8 python tools/preflight.py
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'tools', 'shots')
PAGES = ['info/index.html', 'demo/index.html']
VIEWPORTS = [(1440, 900), (1880, 914), (1280, 720), (390, 844)]

OVERLAP_JS = r"""
() => {
  const boxes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    const cs = getComputedStyle(el);
    if (el.closest('[aria-hidden="true"]')) continue;
    const shut = el.closest('details:not([open])'); if (shut && !el.closest('summary')) continue;
    if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    for (const b of r.getClientRects()) {
      if (b.width < 2 || b.height < 2) continue;
      boxes.push({el, x: b.left, y: b.top + scrollY, w: b.width, h: b.height, t: n.textContent.trim().slice(0, 24)});
    }
  }
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.el === b.el) continue;
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > 2 && iy > 2) hits.push(`"${a.t}" x "${b.t}" @ y${Math.round(a.y)}`);
    if (hits.length > 20) break;
  }
  return {
    overlaps: hits,
    overflow: document.documentElement.scrollWidth - innerWidth,
    tbd: document.querySelectorAll('.tbd').length,
    slots: document.querySelectorAll('.slot').length,
  };
}
"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(Quiet, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    os.makedirs(SHOTS, exist_ok=True)
    srv = serve()
    base = f'http://127.0.0.1:{srv.server_address[1]}/'
    report, bad = [], 0
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='msedge', headless=True)
        for page_path in PAGES:
            for w, h in VIEWPORTS:
                ctx = browser.new_context(viewport={'width': w, 'height': h})
                page = ctx.new_page()
                errors, failed = [], []
                page.on('console', lambda m: m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') and errors.append(m.text))
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('response', lambda r: r.status >= 400 and 'favicon' not in r.url and failed.append(f'{r.status} {r.url}'))
                page.goto(base + page_path, wait_until='load')
                page.wait_for_timeout(1200)
                res = page.evaluate(OVERLAP_JS)
                name = page_path.split('/')[0]
                page.screenshot(path=os.path.join(SHOTS, f'{name}-{w}.png'), full_page=(name == 'info'))
                row = {'page': page_path, 'viewport': f'{w}x{h}', 'console_errors': errors,
                       'failed_requests': failed, **res}
                problems = len(errors) + len(failed) + len(res['overlaps']) + (res['overflow'] > 0)
                bad += problems
                report.append(row)
                ctx.close()
        browser.close()
    srv.shutdown()
    with open(os.path.join(SHOTS, 'report.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
    for r in report:
        print(f"{r['page']:<18} {r['viewport']:<9} err {len(r['console_errors'])} 404 {len(r['failed_requests'])} "
              f"overflow {r['overflow']} overlap {len(r['overlaps'])} tbd {r['tbd']} slot {r['slots']}")
        for o in r['overlaps'][:5]: print('   overlap', o)
        for e in r['console_errors'][:3]: print('   error', e)
        for e in r['failed_requests'][:3]: print('   fail', e)
    print('PROBLEMS', bad)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())

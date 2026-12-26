// ============================================================
//  모의고사 성적 분석 프록시 (Vercel Serverless Function)
//  브라우저 → /api/mock?action=... → (서버) → 모의고사 Apps Script 웹앱
//
//  실제 GAS 주소는 Vercel 환경변수 MOCK_GAS_URL 에만 있으므로
//  브라우저 소스보기로 노출되지 않습니다.
//  서버가 token=<토큰> 을 붙여 보내므로, 주소를 알아도 토큰 없이는 호출 불가.
//
//  필요한 환경변수
//   MOCK_GAS_URL   : 모의고사 GAS 웹앱 배포 URL(.../exec)  (필수)
//   MOCK_GAS_TOKEN : GAS로 전달할 비밀 토큰 (없으면 GAS_TOKEN 재사용)
//                    GAS 쪽 스크립트 속성 ACCESS_TOKEN 과 같은 값이어야 함
//   APP_PASSWORD   : (공유, 선택) 설정 시 x-app-key 헤더로 접근 제한 — /api/calendar 와 동일 비번
//
//  동작
//   GET  /api/mock?action=bootstrap                         → {ok,keys,count}
//   GET  /api/mock?action=getHistory&studentNo=..&studentName=..  → {ok,rows}
//   POST /api/mock?action=saveAttempt   (body=JSON)         → {ok,id,...}
//   POST /api/mock?action=saveKey       (body=JSON)         → {ok}
// ============================================================

export default async function handler(req, res) {
  const target = process.env.MOCK_GAS_URL;
  if (!target) {
    return res.status(503).json({
      ok: false,
      setup: true,
      error: '모의고사 백엔드가 아직 설정되지 않았습니다. (Vercel 환경변수 MOCK_GAS_URL 필요)',
    });
  }

  // ── 접근 제한 (APP_PASSWORD가 설정된 경우에만 동작, /api/calendar 와 동일) ──
  const pw = process.env.APP_PASSWORD;
  if (pw) {
    const given = req.headers['x-app-key'] || '';
    if (given !== pw) {
      return res.status(401).json({ ok: false, error: '접근 권한이 없습니다.' });
    }
  }
  if (req.query && req.query.ping) {
    return res.status(200).json({ ok: true, auth: !!pw });
  }

  // 브라우저가 보낸 쿼리(ping 제외) + 서버 토큰
  const { ping, ...rest } = req.query || {};
  const params = { ...rest };
  const tok = process.env.MOCK_GAS_TOKEN || process.env.GAS_TOKEN;
  if (tok) params.token = tok;
  const qs = new URLSearchParams(params).toString();
  const url = target + (target.includes('?') ? '&' : '?') + qs;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const init = { method: req.method, redirect: 'follow', signal: ctrl.signal };
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
      init.body = body;
      init.headers = { 'Content-Type': 'text/plain;charset=utf-8' }; // GAS 권장 방식
    }
    const r = await fetch(url, init);
    const text = await r.text();
    clearTimeout(timer);
    res.setHeader('Content-Type', r.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(r.ok ? 200 : r.status).send(text);
  } catch (err) {
    clearTimeout(timer);
    const msg = err.name === 'AbortError'
      ? '구글 서버 응답 시간 초과(25초)'
      : '프록시 호출 실패: ' + err.message;
    return res.status(502).json({ ok: false, error: msg });
  }
}

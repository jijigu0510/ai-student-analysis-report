// ============================================================
//  학년부 공유 일정 캘린더 프록시 (Vercel Serverless Function)
//  브라우저 → /api/calendar?... → (서버) → Google Apps Script 웹앱
//
//  실제 GAS 주소는 Vercel 환경변수 CAL_GAS_URL 에만 있으므로
//  브라우저 소스보기로 노출되지 않습니다.
//  서버가 token=<GAS_TOKEN> 을 붙여 보내므로, 주소를 알아도 토큰 없이는 호출 불가.
//
//  필요한 환경변수
//   CAL_GAS_URL : 캘린더 GAS 웹앱 배포 URL(.../exec) (필수)
//   GAS_TOKEN   : GAS로 전달할 비밀 토큰 (GAS가 ACCESS_TOKEN 스크립트 속성과 비교)
//
//  동작
//   GET  /api/calendar?action=list&from=YYYY-MM-DD&to=YYYY-MM-DD → 일정 목록
//   POST /api/calendar  {action:'add'|'update'|'delete', ...}     → 등록/수정/삭제
// ============================================================

export default async function handler(req, res) {
  const target = process.env.CAL_GAS_URL;
  if (!target) {
    return res.status(503).json({
      ok: false,
      setup: true,
      error: '공유 캘린더 백엔드가 아직 설정되지 않았습니다. (Vercel 환경변수 CAL_GAS_URL 필요)',
    });
  }

  // 브라우저가 보낸 쿼리 + 서버 토큰
  const params = { ...(req.query || {}) };
  if (process.env.GAS_TOKEN) params.token = process.env.GAS_TOKEN;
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

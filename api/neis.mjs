// ============================================================
//  NEIS 오픈API 프록시 (Vercel Serverless Function)
//  브라우저 → /api/neis?ep=hisTimetable&... → (서버) → open.neis.go.kr
//
//  NEIS 인증키는 Vercel 환경변수에만 있으므로
//  브라우저 개발자도구·소스보기로 노출되지 않습니다.
//
//  보안상 학교는 서버에서 부안고로 고정(기본값)되어,
//  이 엔드포인트로는 부안고 공개 데이터만 조회됩니다.
//
//  필요한 환경변수
//   NEIS_KEY    : NEIS 오픈API 인증키 (필수)
//   NEIS_OFFICE : 시도교육청코드 (선택, 기본 P10 = 전북특별자치도교육청)
//   NEIS_SCHOOL : 표준학교코드 (선택, 기본 8321203 = 부안고등학교)
// ============================================================

const ALLOWED_EP = new Set(['hisTimetable']);        // 고등학교 시간표만 허용
const PASS_PARAMS = ['GRADE', 'CLASS_NM', 'ALL_TI_YMD', 'TI_FROM_YMD', 'TI_TO_YMD', 'AY', 'SEM', 'pIndex', 'pSize'];

export default async function handler(req, res) {
  const KEY = process.env.NEIS_KEY;
  if (!KEY) {
    return res.status(500).json({ success: false, error: 'NEIS_KEY 환경변수가 설정되지 않았습니다.' });
  }

  const ep = String((req.query && req.query.ep) || 'hisTimetable');
  if (!ALLOWED_EP.has(ep)) {
    return res.status(400).json({ success: false, error: `허용되지 않은 엔드포인트: ${ep}` });
  }

  // 학교는 서버에서 고정(클라이언트 값 무시) → 키 오남용 방지
  const OFFICE = process.env.NEIS_OFFICE || 'P10';
  const SCHOOL = process.env.NEIS_SCHOOL || '8321203';

  const params = new URLSearchParams();
  params.set('KEY', KEY);
  params.set('Type', 'json');
  params.set('ATPT_OFCDC_SC_CODE', OFFICE);
  params.set('SD_SCHUL_CODE', SCHOOL);
  if (!(req.query && req.query.pSize)) params.set('pSize', '500');
  for (const k of PASS_PARAMS) {
    const v = req.query && req.query[k];
    if (v != null && v !== '') params.set(k, String(v));
  }

  const url = 'https://open.neis.go.kr/hub/' + ep + '?' + params.toString();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    const text = await r.text();
    clearTimeout(timer);
    res.setHeader('Content-Type', r.headers.get('content-type') || 'application/json; charset=utf-8');
    // 시간표는 자주 바뀌지 않으므로 5분 캐시(CDN/브라우저)
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
    return res.status(r.ok ? 200 : r.status).send(text);
  } catch (err) {
    clearTimeout(timer);
    const msg = err.name === 'AbortError' ? 'NEIS 응답 시간 초과(20초)' : '프록시 호출 실패: ' + err.message;
    return res.status(502).json({ success: false, error: msg });
  }
}

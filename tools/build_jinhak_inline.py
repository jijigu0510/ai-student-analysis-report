# -*- coding: utf-8 -*-
"""
진학지도 프로그램(index.html + 동반 JS/CSS + 로고)을 자립형 HTML로 합쳐
교무실.html 안에 window.__ADM_DOC 로 주입한다. (iframe srcdoc 내장용)

- 교무실.html 의 진학 탭은 외부 파일(index.html, *.js, styles.css)을 로딩하지 않고
  이 번들만으로 진학지도 프로그램 전체를 렌더한다.
- 재실행 가능(idempotent): 기존 번들 스크립트를 먼저 제거하고 새로 주입한다.
- index.html 이나 동반 파일을 수정하면 이 스크립트를 다시 실행해서 교무실.html 을 재생성한다:
      python -I tools/build_jinhak_inline.py
"""
import re, base64, io, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # tools/ 의 상위 = 프로젝트 루트

# type="module" 인 firebase-visitors.js 는 아래에서 따로 처리한다.
COMPANIONS = [
    "csat_data.js", "csat-check.js", "interview_data.js", "recommended_subjects.js", "passfail_reports.js",
    "card.js", "app.js", "grade-rank.js", "univ-score.js", "admission_dist.js",
    "susi_ipgyeol_data.js", "susi-ipgyeol.js", "hexagon.js", "admission-analysis.js",
]

def readf(name):
    with io.open(os.path.join(ROOT, name), "r", encoding="utf-8") as f:
        return f.read()

def readb(name):
    with open(os.path.join(ROOT, name), "rb") as f:
        return f.read()

# 1) index.html
idx = readf("index.html")

# 2) embed 강제 (srcdoc 은 ?embed=1 쿼리가 없음)
before = idx
idx = idx.replace(
    "if(new URLSearchParams(location.search).get('embed')==='1'){",
    "if(true){ /* srcdoc 내장: 항상 embed 모드 */",
)
assert idx != before, "embed 조건 치환 실패"

# 3) 동반 JS 인라인 (내용 안의 </script> -> <\/script> 로 iframe HTML 파서 보호)
for fn in COMPANIONS:
    content = readf(fn).replace("</script>", "<\\/script>")
    pat = re.compile(r'<script[^>]*\ssrc="' + re.escape(fn) + r'(?:\?[^"]*)?"[^>]*></script>')
    new = '<script data-inlined="' + fn + '">\n' + content + '\n</script>'
    idx, n = pat.subn(lambda m: new, idx, count=1)
    assert n == 1, "동반 JS 인라인 실패: " + fn + " (matched " + str(n) + ")"

# 3b) firebase-visitors.js (ES module) — type="module" 보존 + firebase-config.js 인라인
fv = readf("firebase-visitors.js")
cfg = readf("firebase-config.js").replace("export const firebaseConfig", "const firebaseConfig")
before = fv
fv = fv.replace("import { firebaseConfig } from './firebase-config.js';", cfg)
assert fv != before, "firebase-config import 치환 실패"
fv = fv.replace("</script>", "<\\/script>")
pat = re.compile(
    r'<script[^>]*\stype="module"[^>]*\ssrc="firebase-visitors\.js(?:\?[^"]*)?"[^>]*></script>'
    r'|<script[^>]*\ssrc="firebase-visitors\.js(?:\?[^"]*)?"[^>]*\stype="module"[^>]*></script>'
)
idx, n = pat.subn(lambda m: '<script type="module" data-inlined="firebase-visitors.js">\n' + fv + '\n</script>', idx, count=1)
assert n == 1, "firebase-visitors 인라인 실패 (matched " + str(n) + ")"

# 4) styles.css 인라인
css = readf("styles.css")
pat = re.compile(r'<link[^>]*\shref="styles\.css(?:\?[^"]*)?"[^>]*>')
idx, n = pat.subn(lambda m: '<style data-inlined="styles.css">\n' + css + '\n</style>', idx, count=1)
assert n == 1, "styles.css 인라인 실패 (matched " + str(n) + ")"

# 5) 로고 PNG -> data URI
logo_uri = "data:image/png;base64," + base64.b64encode(readb("부안고등학교 로고.png")).decode("ascii")
before = idx
idx = idx.replace('src="부안고등학교%20로고.png"', 'src="' + logo_uri + '"')
idx = idx.replace('src="부안고등학교 로고.png"', 'src="' + logo_uri + '"')
assert idx != before, "로고 인라인 실패"

ADM_DOC = idx
print("ADM_DOC size: %.2f MB" % (len(ADM_DOC.encode("utf-8")) / 1048576.0))

# 6) 템플릿 리터럴 이스케이프 (바깥 교무실 HTML 파서 + JS 문자열 안전)
#    순서: \ -> \\ , ` -> \` , ${ -> \${ , </script> -> <\/script>
esc = ADM_DOC
esc = esc.replace("\\", "\\\\")
esc = esc.replace("`", "\\`")
esc = esc.replace("${", "\\${")
esc = esc.replace("</script>", "<\\/script>")
bundle_tag = '<script id="adm-doc-bundle">window.__ADM_DOC=`' + esc + '`;</script>'

# 7) 교무실.html 에 주입 (기존 번들 제거 후 <head> 끝에 — 메인 스크립트보다 먼저 정의되게)
gm = readf("교무실.html")
gm = re.sub(r'<script id="adm-doc-bundle">.*?</script>\s*', '', gm, flags=re.DOTALL)
i = gm.find("</head>")
assert i != -1, "교무실.html 에 </head> 없음"
gm = gm[:i] + bundle_tag + "\n" + gm[i:]

with io.open(os.path.join(ROOT, "교무실.html"), "w", encoding="utf-8") as f:
    f.write(gm)
print("교무실.html size: %.2f MB" % (len(gm.encode("utf-8")) / 1048576.0))
print("OK")

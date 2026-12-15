# -*- coding: utf-8 -*-
"""
학생용 시간표 PDF → 내장 시간표 데이터(timetable_2026_2.js) 추출 스크립트
=====================================================================

'학생별 교육과정 확인하기'(교무실.html) 기능은 두 경로로 시간표를 읽습니다.
  1) 웹앱에서 시간표 PDF를 직접 업로드  → 브라우저가 그 자리에서 파싱(기본 사용 권장)
  2) 내장 데이터(교육과정/timetable_2026_2.js) → PDF 업로드가 없을 때 사용

이 스크립트는 (2)의 내장 데이터를 만들거나 갱신할 때 씁니다.
학기가 바뀌어 시간표가 달라지면:
    pip install pdfplumber
    python extract_timetable.py "<새 시간표(학생용).pdf>"  [출력.js]
그리고 생성된 js 파일을 교무실.html 의 <script src="교육과정/timetable_2026_2.js"> 로 연결하세요.
(파일명을 바꾸면 교무실.html 의 script 경로와 window.BAGO_TIMETABLE_... 변수명도 함께 맞춰야 합니다.)

※ 중요: 아래 좌표(열 중심 CENTERS, 행 밴드 Y2/Y3)는 2026 2학기 양식 기준입니다.
  학교가 시간표 '양식' 자체(칸 크기·위치)를 바꾸면 좌표를 다시 잡아야 합니다.
  (디버그: --dump 옵션으로 추출 결과를 사람이 읽을 수 있게 출력)

데이터 구조:
  window.BAGO_TIMETABLE_2026_2['2'|'3'][반 0~6 = 1반..6반,특별실][교시 0~34 = 월1..금7]
  각 칸: {t:'s',set,abbr,room} 세트수업 | {t:'x',label} 자율/진로/창체/공강/동아리
        | {t:'c',label,room} 공통과목 | null 빈칸
"""
import sys, json, re
try:
    import pdfplumber
except ImportError:
    sys.exit("pdfplumber가 필요합니다:  pip install pdfplumber")

# --- 2026 2학기 양식 좌표(기준 페이지 1031 x 728 pt) ---------------------------
PAGE_W, PAGE_H = 1031, 728
CENTERS = [73,100,128,155,182,209,236, 264,291,318,345,372,400,427,
           454,481,508,536,563,590,617, 644,672,699,726,753,780,808,
           835,862,889,916,944,971,998]          # 월1..금7 (35열)
Y2 = [254,274,294,314,334,354,373,393]            # 2학년 1반..6반,특별실 (7행)
Y3 = [393,413,433,453,473,492,512,532]            # 3학년 1반..6반,특별실 (7행)
SPECIAL = {"자율","진로","창체","공강","동아리"}
VAR_NAME = "BAGO_TIMETABLE_2026_2"

def col_of(x, sx, tol=13):
    best, bd = -1, 1e9
    for i, c in enumerate(CENTERS):
        d = abs(x - c*sx)
        if d < bd: bd, best = d, i
    return best if bd <= tol*sx else -1

def parse_cell(lines):
    if not lines: return None
    top = lines[0].replace(" ", "")
    room = lines[1].strip() if len(lines) > 1 else ""
    full = "".join(lines).replace(" ", "")
    for s in SPECIAL:
        if top == s or full == s: return {"t":"x","label":s}
    m = re.match(r"^([A-I])(\d?)_(.+)$", top)
    if m: return {"t":"s","set":m.group(1)+(m.group(2) or ""),"abbr":m.group(3),"room":room}
    return {"t":"c","label":lines[0].strip(),"room":room}

def build(words, ybands, sx, sy):
    rows = []
    for r in range(len(ybands)-1):
        y0, y1 = ybands[r]*sy, ybands[r+1]*sy
        cols = {}
        for w in words:
            cy = (w["top"]+w["bottom"])/2
            if y0 <= cy < y1:
                ci = col_of((w["x0"]+w["x1"])/2, sx)
                if ci >= 0: cols.setdefault(ci, []).append(w)
        row = []
        for ci in range(35):
            ws = sorted(cols.get(ci, []), key=lambda w:(w["top"], w["x0"]))
            if not ws: row.append(None); continue
            groups = []
            for w in ws:
                if not groups or abs(w["top"]-groups[-1][0]) > 6*sy:
                    groups.append([w["top"], []])
                groups[-1][1].append(w)
            lines = [" ".join(x["text"] for x in sorted(g[1], key=lambda w:w["x0"])).strip() for g in groups]
            row.append(parse_cell(lines))
        rows.append(row)
    return rows

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dump = "--dump" in sys.argv
    if not args:
        sys.exit('사용법: python extract_timetable.py "시간표(학생용).pdf" [출력.js] [--dump]')
    pdf_path = args[0]
    out_path = args[1] if len(args) > 1 else "timetable_2026_2.js"
    page = pdfplumber.open(pdf_path).pages[0]
    sx, sy = page.width/PAGE_W, page.height/PAGE_H
    words = page.extract_words(keep_blank_chars=False)
    data = {"2": build(words, Y2, sx, sy), "3": build(words, Y3, sx, sy)}

    if dump:
        days = ["월","화","수","목","금"]; bans = ["1반","2반","3반","4반","5반","6반","특별실"]
        for g in ("2","3"):
            for bi, row in enumerate(data[g]):
                print(f"\n== {g}학년 {bans[bi]} ==")
                for d in range(5):
                    seg = row[d*7:(d+1)*7]
                    def fmt(c):
                        if not c: return ""
                        if c["t"]=="s": return f"{c['set']}_{c['abbr']}/{c['room']}"
                        if c["t"]=="x": return c["label"]
                        return c.get("label","")
                    print(f"  {days[d]}: " + " | ".join(f"{i+1}:{fmt(c)}" for i,c in enumerate(seg) if c))

    for g in data:
        sets = {c["set"][0] for row in data[g] for c in row if c and c["t"]=="s"}
        if len(sets) < 7:
            print(f"⚠️  경고: {g}학년에서 세트를 {len(sets)}개만 읽었습니다. 좌표/양식을 확인하세요.")

    js = (f"/* {out_path} — 학생용 시간표 PDF에서 자동 추출 (extract_timetable.py)\n"
          f"   구조: window.{VAR_NAME}['2'|'3'][반0~6][교시0~34].  재생성: python extract_timetable.py <pdf> */\n"
          f"window.{VAR_NAME} = " + json.dumps(data, ensure_ascii=False, separators=(",",":")) + ";\n")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(js)
    print(f"✅ 저장: {out_path}  ({len(js)} bytes)")

if __name__ == "__main__":
    main()

# 선생님용 전달 묶음을 만듦 (GitHub Actions가 master에 올라올 때마다 실행)
# 1) 저장소 파일을 복사 → 2) 포트폴리오 전용 부분(내 시트 주소, 체험 계정)을 뺌 → 3) 안내서 HTML + zip
import os, re, sys, shutil, subprocess, zipfile, datetime, markdown
OUT = sys.argv[1] if len(sys.argv) > 1 else "dist"
ROOT = os.path.join(OUT, "나의책장"); FILES = os.path.join(ROOT, "저장소에_올릴_파일")
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(FILES)
for f in subprocess.check_output(["git", "-c", "core.quotepath=off", "ls-files", "-z"]).decode().split("\0"):
    if not f or f.startswith(".github/"): continue
    os.makedirs(os.path.dirname(os.path.join(FILES, f)) or FILES, exist_ok=True); shutil.copy2(f, os.path.join(FILES, f))

p = os.path.join(FILES, "index.html"); s = open(p, encoding="utf-8").read()
for pat, rep in [(r'  구글시트주소: "https://script\.google\.com/[^"]*",', '  구글시트주소: "",'),
                 (r'\.login \.demo-note \{[^\n]*\n', ''),
                 (r'    <p class="demo-note" id="demoNote" hidden>[^\n]*\n', ''),
                 (r'  \$\("#demoNote"\)\.hidden = [^\n]*\n', ''),
                 (r'// 포트폴리오: 체험 계정.*?\n(?=async function startCloud)', ''),
                 (r'if \(!ses\) \{ if \(!\(DEMO && await demoLogin\(\)\)\) openLogin\(\); return; \}', 'if (!ses) { openLogin(); return; }'),
                 (r'const DEMO = [^\n]*\n', '')]:
    s = re.sub(pat, rep, s, flags=re.S)
left = [w for w in ["jeanychoi", "AKfyc", "DEMO", "demoLogin", "demoNote"] if w in s]
if left: sys.exit("포트폴리오 전용 코드가 남아 있어요: " + ", ".join(left))   # 남으면 묶음을 만들지 않음
open(p, "w", encoding="utf-8").write(s)

CSS='''body{margin:0;background:#f6f4f0;color:#1d1b18;font:17px/1.75 "Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif}
nav{position:sticky;top:0;z-index:2;background:rgb(246 244 240/.94);backdrop-filter:blur(6px);border-bottom:1px solid #e4ddd2}
nav div{max-width:820px;margin:0 auto;padding:12px 24px;display:flex;gap:8px;flex-wrap:wrap}
nav a{padding:7px 14px;border-radius:99px;background:#fffdf8;box-shadow:0 1px 2px rgb(40 32 24/.05),0 6px 18px rgb(40 32 24/.06);color:#1d1b18;text-decoration:none;font-size:.9rem;font-weight:600}
main{max-width:820px;margin:0 auto;padding:24px 24px 120px}
section{padding-top:24px} section+section{margin-top:72px;border-top:3px solid #1d1b18}
h1{font-size:2rem;letter-spacing:-.03em;margin:24px 0 16px} h2{margin-top:56px;padding-top:24px;border-top:1px solid #d9d1c4;font-size:1.4rem} h3{margin-top:32px;font-size:1.1rem}
table{border-collapse:collapse;width:100%;margin:14px 0;font-size:.94rem;background:#fff} th,td{border:1px solid #e4ddd2;padding:9px 12px;text-align:left;vertical-align:top} th{background:#efe9e0}
pre{background:#fff;border:1px solid #e4ddd2;padding:14px 16px;border-radius:8px;overflow:auto;font-size:.9rem;line-height:1.6;white-space:pre-wrap} code{font-family:Consolas,monospace;font-size:.9em;background:#efe9e0;padding:1px 5px;border-radius:4px} pre code{background:none;padding:0}
blockquote{margin:18px 0;padding:12px 18px;background:#fbf3e6;border-left:4px solid #a8774f;border-radius:4px} blockquote p{margin:6px 0} hr{display:none} a{color:#7a5236} li{margin:4px 0}
.intro{background:#fffdf8;border-radius:12px;padding:20px 24px;box-shadow:0 1px 2px rgb(40 32 24/.05),0 6px 18px rgb(40 32 24/.06);margin-top:24px}
@media print{nav{display:none} section+section{break-before:page}}'''
today = datetime.date.today()
docs = [("setup", "1. 처음 설정하기", "1_처음_설정하기"), ("edit", "2. 고치고 만들기", "2_고치고_만들기"), ("req", "3. 요청문 모음", "3_요청문_모음")]
secs = "".join(f'<section id="{i}">' + markdown.markdown(open(os.path.join(FILES, "안내서", f + ".md"), encoding="utf-8").read(), extensions=["tables", "fenced_code"]).replace("[ ]", "☐") + "</section>" for i, _, f in docs)
nav = "".join(f'<a href="#{i}">{t}</a>' for i, t, _ in docs)
intro = f'<div class="intro"><b>이 문서는 저장소의 <code>안내서</code> 폴더 내용을 읽기 쉽게 모은 거예요.</b> ({today.year}년 {today.month}월 {today.day}일 판)<br>처음에는 <b>1. 처음 설정하기</b>를 순서대로 따라 하세요. GitHub에 올릴 파일은 옆의 <b>저장소에_올릴_파일</b> 폴더에 있어요.</div>'
open(os.path.join(ROOT, "안내서 먼저 읽기.html"), "w", encoding="utf-8").write(f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>나의 책장 — 안내서</title><style>{CSS}</style></head><body><nav><div>{nav}</div></nav><main>{intro}{secs}</main></body></html>')

zp = os.path.join(OUT, "my-bookshelf-for-teachers.zip")
with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
    for root, dirs, files in os.walk(ROOT):
        dirs.sort(); z.write(root, os.path.relpath(root, OUT) + "/")
        for f in sorted(files): z.write(os.path.join(root, f), os.path.relpath(os.path.join(root, f), OUT))
print(zp, os.path.getsize(zp))

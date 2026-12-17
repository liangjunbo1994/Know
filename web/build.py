"""Compile the Markdown syllabus into a standalone page."""
from html import escape
from pathlib import Path
import re
import sys
import markdown

root = Path(__file__).resolve().parent.parent
text = (root / "深度学习与智能系统学习地图.md").read_text(encoding="utf8")
intro, *parts = text.split("\n## ")
assert parts
menu, blocks = [], []
lessons = []
count = 0
for i, part in enumerate(parts):
    header, _, *lines = part.strip().splitlines()
    num, title = header.split(" ", 1)
    assert num == f"{i:02d}" and lines
    folder = root / f"{num}-{title}"
    sections = []
    j = 0
    for line in lines:
        if not line.strip():
            continue
        if line.startswith("### "):
            sections.append((line[4:], []))
            continue
        if not sections:
            sections.append(("", []))
        rows = sections[-1][1]
        j += 1
        level, name, desc = line.removeprefix("- ").split("｜")
        assert level in ("重点", "速览", "查阅")
        if "--scaffold" in sys.argv:
            assert re.fullmatch(r"[\w-]+", title)
            if i in (0, 1, 2):
                assert re.fullmatch(r"[\w -]+", name)
            folder.mkdir(exist_ok=True)
            stem = f"{j:02d}-{name}" if i in (1, 2) else name
            if i in (0, 1):
                target = folder / (stem + ".md")
                if not target.exists():
                    target.write_text(f"# {name}\n\n大纲 · {level}｜{desc}\n", encoding="utf8")
            elif title == "计算机视觉":
                (folder / stem).mkdir(exist_ok=True)
        count += 1
        topic = escape(name)
        if num in ("00", "01"):
            prefix = "" if num == "00" else f"{j:02d}-"
            source = (folder / f"{prefix}{name}.md").read_text(encoding="utf8")
            assert source.startswith(f"# {name}\n") and "大纲 · " not in source
            key = f"read-{num}-{j:02d}"
            body = markdown.markdown(source, extensions=["tables", "fenced_code"])
            def size_table(match):
                columns = len(re.findall(r"<th(?:\s|>)", match.group(1)))
                return f'<table class="table-{columns}">{match.group(1)}</table>'
            body = re.sub(r"<table>(.*?)</table>", size_table, body, flags=re.S)
            lessons.append((key, topic, num, escape(title), body))
            topic = f'<a class="read" href="#{key}">{topic}</a>'
        rows.append(f'<li><i>{j:02d}</i><div><b>{topic}</b>'
                    f'<p>{escape(desc)}</p></div></li>')
    label = escape(title)
    menu.append(f'<a href="#m{num}"><i>{num}</i>{label}</a>')
    opened = " open" if i in (0, 1) else ""
    content = []
    for heading, items in sections:
        assert items
        subtitle = f"<h3>{escape(heading)}</h3>" if heading else ""
        content.append(f'<div class="topic-group">{subtitle}<ol>{"".join(items)}</ol></div>')
    blocks.append(f'<details id="m{num}"{opened}><summary><i>{num}</i><strong>{label}</strong>'
                  f'<small>{j} 个专题</small></summary>{"".join(content)}</details>')

if "--scaffold" in sys.argv:
    for name in ("papers", "implementations", "notebooks", "assets", "projects"):
        (root / name).mkdir(exist_ok=True)
articles = []
for k, (key, topic, num, module, body) in enumerate(lessons):
    prev = (f'<a href="#{lessons[k-1][0]}">← {lessons[k-1][1]}</a>'
            if k else '<a href="#top">← 学习地图</a>')
    nxt = (f'<a href="#{lessons[k+1][0]}">{lessons[k+1][1]} →</a>'
           if k+1 < len(lessons) else '<a href="#m01">返回目录 ↑</a>')
    articles.append(f'<article id="{key}" hidden><a href="#m{num}">← {num} {module}</a>'
                    f'{body}'
                    f'<footer>{prev}{nxt}</footer></article>')
page = (root / "web/reader.html").read_text(encoding="utf8")
for key, value in dict(menu="".join(menu), blocks="\n".join(blocks), modules=len(parts), count=count,
                       articles="\n".join(articles), route=escape(intro.strip().splitlines()[-1])).items():
    page = page.replace("{{" + key + "}}", str(value))
assert "{{" not in page
assert set(re.findall('href="#(m[0-9]+)"', page)) == set(re.findall('id="(m[0-9]+)"', page))
assert not set(re.findall(r'href="#([^"]+)"', page)).difference(re.findall(r' id="([^"]+)"', page))
output = root / "_site" if "--site" in sys.argv else root
output.mkdir(exist_ok=True)
(output / "index.html").write_text(page, encoding="utf8")
print(f"{len(parts)} modules / {count} topics; navigation checked")

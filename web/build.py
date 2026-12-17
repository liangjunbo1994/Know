"""Compile the Markdown syllabus into a standalone page."""
from html import escape
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parent.parent
text = (root / "深度学习与智能系统学习地图.md").read_text(encoding="utf8")
intro, *parts = text.split("\n## ")
assert parts
menu, blocks = [], []
count = focus = 0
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
        focus += level == "重点"
        rows.append(f'<li data-level="{level}"><i>{j:02d}</i><div><b>{escape(name)}</b>'
                    f'<p>{escape(desc)}</p></div><em>{level}</em></li>')
    label = escape(title)
    menu.append(f'<a href="#m{num}"><i>{num}</i>{label}</a>')
    opened = " open" if i in (0, 7) else ""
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
page = (root / "web/reader.html").read_text(encoding="utf8")
for key, value in dict(menu="".join(menu), blocks="\n".join(blocks), modules=len(parts), count=count, focus=focus,
                       route=escape(intro.strip().splitlines()[-1])).items():
    page = page.replace("{{" + key + "}}", str(value))
assert "{{" not in page
assert set(re.findall('href="#(m[0-9]+)"', page)) == set(re.findall('id="(m[0-9]+)"', page))
output = root / "_site" if "--site" in sys.argv else root
output.mkdir(exist_ok=True)
(output / "index.html").write_text(page, encoding="utf8")
print(f"{len(parts)} modules / {count} topics / {focus} priority; navigation checked")

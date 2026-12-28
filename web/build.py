"""Compile the Markdown syllabus into a standalone page."""
from html import escape
from pathlib import Path
import json
import shutil
import re
import sys
import markdown

root = Path(__file__).resolve().parent.parent
study = root / "02-学习"
text = (study / "深度学习与智能系统学习地图.md").read_text(encoding="utf8")
intro, *parts = text.split("\n## ")
assert parts
menu, blocks = [], []
lessons = []
count = 0
for i, part in enumerate(parts):
    header, _, *lines = part.strip().splitlines()
    num, title = header.split(" ", 1)
    assert num == f"{i:02d}" and lines
    folder = study / f"{num}-{title}"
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
            folder.mkdir(exist_ok=True)
        count += 1
        search_key = ""
        topic = escape(name)
        # Existing file numbers are permanent article IDs, independent of syllabus order.
        sources = [path for path in folder.glob("*.md")
                   if re.sub(r"^\d+-", "", path.stem) == name]
        assert len(sources) <= 1, name
        if sources:
            path = sources[0]
            source = path.read_text(encoding="utf8")
            assert source.startswith(f"# {name}\n") and "大纲 · " not in source
            legacy = {"人工智能发展时间线": "01", "核心技术演进关系": "02"}
            article_id = legacy.get(path.stem, path.stem.split("-", 1)[0])
            assert article_id.isdigit(), path
            key = f"read-{num}-{article_id}"
            assert all(item[0] != key for item in lessons), key
            source = source.replace("](https://liangjunbo1994.github.io/Know/#read-", "](#read-")
            # Section anchors preserve bookmarks to the former short lessons.
            headings = re.findall(r"^## (.+) <!-- (read-[\w-]+) -->$", source, re.M)
            source = re.sub(r" <!-- (read-[\w-]+) -->", r" {#\1}", source)
            body = markdown.markdown(source, extensions=["tables", "fenced_code", "attr_list"])
            assert not any(re.search(r"\n\s*(?:-\s|\d+\.\s)", m.group(1))
                           for m in re.finditer(r"<p>([\s\S]*?)</p>", body)), f"Unrendered list in {path}"
            if headings:
                toc = "".join(f'<a href="#{anchor}">{escape(label)}</a>'
                              for label, anchor in headings)
                body = body.replace("</h1>", f'</h1><div class="contents">{toc}</div>', 1)
                search_key = key
            def size_table(match):
                columns = len(re.findall(r"<th(?:\s|>)", match.group(1)))
                return f'<table class="table-{columns}">{match.group(1)}</table>'
            body = re.sub(r"<table>(.*?)</table>", size_table, body, flags=re.S)
            lessons.append((key, topic, num, escape(title), body))
            topic = f'<a class="read" href="#{key}">{topic}</a>'
        search = f' data-article="{search_key}"' if search_key else ""
        rows.append(f'<li{search}><i>{j:02d}</i><div><b>{topic}</b>'
                    f'<p>{level} · {escape(desc)}</p></div></li>')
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
        (study / name).mkdir(exist_ok=True)
articles = []
for k, (key, topic, num, module, body) in enumerate(lessons):
    prev = (f'<a href="#{lessons[k-1][0]}">← {lessons[k-1][1]}</a>'
            if k else '<a href="#top">← 学习地图</a>')
    nxt = (f'<a href="#{lessons[k+1][0]}">{lessons[k+1][1]} →</a>'
           if k+1 < len(lessons) else f'<a href="#m{num}">返回目录 ↑</a>')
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
(root / "index.html").write_text(page, encoding="utf8")
def build_resume():
    # Only read the reviewed public document, never enumerate private drafts.
    source = (root / "03-简历/公开版.md").read_text(encoding="utf8")
    pages = []
    for page_source in source.split("<!-- page -->"):
        intro, *sections = page_source.split("\n## ")
        blocks = [markdown.markdown(intro)]
        for section in sections:
            heading, *projects = section.split("\n### ")
            body = markdown.markdown("## " + heading, extensions=["tables"])
            for project in projects:
                body += "<article>" + markdown.markdown("### " + project) + "</article>"
            blocks.append(f"<section>{body}</section>")
        pages.append('<div class="sheet">' + "".join(blocks) + "</div>")
    html = "".join(pages)
    return (root / "web/resume.html").read_text(encoding="utf8").replace("{{resume}}", html)


if "--site" in sys.argv:
    output = root / "_site"
    output.mkdir(exist_ok=True)
    (output / "resume").mkdir(exist_ok=True)
    (output / "resume/index.html").write_text(build_resume(), encoding="utf8")
    shutil.copyfile(root / "03-简历/公开版.pdf", output / "resume/resume.pdf")
    jobs = root / "web/jobs"
    snapshot = json.loads((jobs / "data.json").read_text(encoding="utf8"))
    assert all(j["loc"].startswith("北京") and "后端" not in j["title"]
               and j["kind"] in {"算法", "应用", "系统"} and j["cat"]
               and len(j["skills"]) == len(set(j["skills"])) for j in snapshot["jobs"])
    assert sum(snapshot["summary"][k] for k in ("民企", "国央企", "科研院所", "待核实")) == snapshot["total"]
    # Never ship raw JD bodies, local import metadata or tracking parameters.
    allowed = set("title company loc pay exp edu kind cat industry own ref url skills state sections".split())
    assert set(snapshot) == set("date total summary sources jobs checked search full groups".split())
    search = snapshot["search"]
    assert set(search) == set("terms pages cards unique beijing previous rechecked excluded".split())
    assert all(type(search[k]) is int and search[k] >= 0 for k in search.keys() - {"rechecked", "terms"})
    assert search["cards"] >= search["unique"] >= search["beijing"]
    assert snapshot["total"] == search["beijing"] + search["previous"]
    assert snapshot["total"] >= snapshot["full"] == len(snapshot["jobs"]) + search["excluded"]
    assert set(search["rechecked"]) == {"算法", "应用", "系统", "排除", "待匹配"}
    assert all(type(n) is int and n >= 0 for n in search["rechecked"].values())
    assert all(re.fullmatch(r"[\w +.-]{1,30}", t) for g, words in search["terms"].items() for t in [g, *words])
    vocabulary = {term for group in snapshot["groups"].values() for term in group}
    ids = set()
    for job in snapshot["jobs"]:
        assert set(job) == allowed and job["state"] in {"完整 JD", "已关闭", "已过期"}
        assert job["own"] in {"民企", "国央企", "科研院所", "待核实"}
        assert 0 <= job["ref"] <= len(snapshot["sources"])
        link = re.fullmatch(r"https://(?:www|m)\.zhipin\.com/job_detail/([\w~-]+)\.html",job["url"])
        assert link and link[1] not in ids
        ids.add(link[1])
        sections = job["sections"]
        assert set(sections) == {"work", "need", "plus", "other"}
        assert all(len(terms) == len(set(terms)) for terms in sections.values())
        assert set(job["skills"]) == set().union(*sections.values()) <= vocabulary
    (output / "jobs").mkdir(exist_ok=True)
    for filename in ("index.html", "style.css", "app.js", "data.json"):
        shutil.copyfile(jobs / filename, output / "jobs" / filename)
    (output / "index.html").write_text(page, encoding="utf8")
print(f"{len(parts)} modules / {count} topics / {len(lessons)} articles; navigation checked")

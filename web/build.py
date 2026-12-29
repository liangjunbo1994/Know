"""Compile the Markdown syllabus into a standalone page."""
from html import escape
from pathlib import Path
from urllib.parse import urlencode
import json
import shutil
import re
import sys
import markdown

root = Path(__file__).resolve().parent.parent
study = root / "02-学习"
ARROW_SVG = ('<div class="darrow" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" '
             'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
             '<path d="M10 3v13M5 11.5L10 16.5l5-5"/></svg></div>')


def render_inline(text):
    html = markdown.markdown(text.strip(), extensions=["attr_list"])
    return re.sub(r"^<p>([\s\S]*)</p>$", r"\1", html.strip())


def render_dcard(chunk):
    lines = [ln.strip() for ln in chunk.strip().splitlines() if ln.strip()]
    head = lines[0]
    m = re.match(r"^\[([^\]]+)\]\s*(.*)$", head)
    if m:
        head_html = f'<div class="dhead"><span class="dbadge">{escape(m.group(1))}</span><span>{render_inline(m.group(2))}</span></div>'
    else:
        head_html = f'<div class="dhead"><span>{render_inline(head)}</span></div>'
    items = [f"<li>{render_inline(ln.removeprefix('- ').strip())}</li>" for ln in lines[1:]]
    body_html = f"<ul>{''.join(items)}</ul>" if items else ""
    return f'<div class="dcard">{head_html}{body_html}</div>'


def compile_diagrams(md_text):
    def repl_flow(match):
        cards = [render_dcard(c) for c in re.split(r"\n---\n", match.group(1).strip()) if c.strip()]
        return f'<div class="diagram flow">{ARROW_SVG.join(cards)}</div>'

    def repl_compare(match):
        cards = [render_dcard(c) for c in re.split(r"\n===\n", match.group(1).strip()) if c.strip()]
        return f'<div class="diagram dgrid">{"".join(cards)}</div>'

    md_text = re.sub(r"```flow\n([\s\S]*?)```", repl_flow, md_text)
    md_text = re.sub(r"```compare\n([\s\S]*?)```", repl_compare, md_text)
    return md_text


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
            # Section anchors preserve bookmarks to the former short lessons; auto-number plain h2s.
            headings = []
            out_lines = []
            in_fence = False
            auto_idx = 0
            for ln in source.splitlines():
                if ln.strip().startswith("```"):
                    in_fence = not in_fence
                if not in_fence and ln.startswith("## "):
                    m_h = re.match(r"^## (.+?) <!-- (read-[\w-]+) -->$", ln)
                    if m_h:
                        raw_label, anchor = m_h.group(1).strip(), m_h.group(2)
                    else:
                        auto_idx += 1
                        raw_label = ln[3:].strip()
                        anchor = f"{key}-s{auto_idx:02d}"
                    headings.append((raw_label.replace("`", ""), anchor))
                    ln = f"## {raw_label} {{#{anchor}}}"
                out_lines.append(ln)
            source = "\n".join(out_lines)
            source = compile_diagrams(source)
            body = markdown.markdown(source, extensions=["tables", "fenced_code", "attr_list"])
            assert not any(re.search(r"\n\s*(?:-\s|\d+\.\s)", m.group(1))
                           for m in re.finditer(r"<p>([\s\S]*?)</p>", body)), f"Unrendered list in {path}"
            side_toc = ""
            if headings:
                toc = "".join(f'<a href="#{anchor}">{escape(label)}</a>'
                              for label, anchor in headings)
                body = body.replace("</h1>", f'</h1><div class="contents">{toc}</div>', 1)
                side_items = "".join(
                    f'<a href="#{anchor}"><i>{idx:02d}</i><span>{escape(label)}</span></a>'
                    for idx, (label, anchor) in enumerate(headings, 1)
                )
                side_toc = f'<div class="toc-title">本篇目录</div><div class="toc-list">{side_items}</div>'
                search_key = key
            def size_table(match):
                columns = len(re.findall(r"<th(?:\s|>)", match.group(1)))
                return f'<table class="table-{columns}">{match.group(1)}</table>'
            body = re.sub(r"<table>(.*?)</table>", size_table, body, flags=re.S)
            lessons.append((key, topic, num, escape(title), body, side_toc))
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
for k, (key, topic, num, module, body, side_toc) in enumerate(lessons):
    prev = (f'<a href="#{lessons[k-1][0]}">← {lessons[k-1][1]}</a>'
            if k else '<a href="#top">← 学习地图</a>')
    nxt = (f'<a href="#{lessons[k+1][0]}">{lessons[k+1][1]} →</a>'
           if k+1 < len(lessons) else f'<a href="#m{num}">返回目录 ↑</a>')
    back = f'<a class="back-link" href="#m{num}">← {num} {module}</a>'
    articles.append(
        f'<article id="{key}" hidden>'
        f'<aside class="toc" aria-label="本篇目录">{back}<a class="toc-h1" href="#{key}">{topic}</a>{side_toc}</aside>'
        f'<div class="abody"><div class="mobile-back">{back}</div>{body}<footer>{prev}{nxt}</footer></div>'
        f'</article>'
    )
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


def build_jd_skills(template, source, snapshot, scope, vocabulary):
    # 和技能详解共用样本范围。只从任职要求计数，参考表述不参与匹配。
    categories = scope["categories"]
    rows = [j for j in snapshot["jobs"] if j["state"] == "完整 JD"
            and j["kind"] == "算法" and j["cat"] in categories]
    needs = [set(j["sections"]["need"]) for j in rows]
    sample = "、".join(f'{cat} {sum(j["cat"] == cat for j in rows)} 岗' for cat in categories)
    minimum = 8
    directory, options, sections = [], [], []
    slugs = set()
    for index, line in enumerate(source.read_text(encoding="utf8").splitlines(), 1):
        slug, title, keywords, body = line.split("|")
        assert re.fullmatch("[a-z-]+", slug) and slug not in slugs and body and title
        slugs.add(slug)
        terms = keywords.split(",")
        assert set(terms) <= vocabulary and len(terms) == len(set(terms)), title
        counts = {t: sum(t in need for need in needs) for t in terms}
        frequent = [t for t in sorted(terms, key=counts.get, reverse=True) if counts[t] >= minimum]
        assert frequent, f"请复核「{title}」的高频词和样本范围"
        hits = sum(not need.isdisjoint(frequent) for need in needs)
        rate = f"{hits / len(rows):.1%}"
        links = []
        for term in frequent:
            query = urlencode(dict(skill=term, field="need", scope=scope["name"]))
            links.append(f'<a href="../skills/?{escape(query)}">{escape(term)} <b>{counts[term]} 岗</b></a>')
        number, title = f"{index:02d}", escape(title)
        directory.append(f'<a href="#{slug}"><span>{number}</span><strong>{title}</strong>'
                         f'<b>{rate}</b><i aria-hidden="true" style="--rate:{rate}"></i></a>')
        options.append(f'<option value="{slug}">{number}　{title}</option>')
        sections.append(f'''<section id="{slug}">
<div class="skill-heading"><span>{number}</span><h2>{title}</h2>
<button type="button" aria-label="复制{title}"><svg aria-hidden="true"><use href="#copy"/></svg>复制</button></div>
<p>{escape(body)}</p>
<details><summary><span>任职要求中 {hits} / {len(rows)} 岗提及</span>查看 {len(links)} 个高频词</summary>
<div class="keywords">{"".join(links)}</div></details>
</section>''')
    assert len(sections) == 8
    for key, value in dict(checked=snapshot["checked"], total=len(rows), sample=sample, minimum=minimum,
                           directory="".join(directory), options="".join(options), sections="\n".join(sections)).items():
        template = template.replace("{{" + key + "}}", str(value))
    return template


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
    allowed = set("title company loc pay exp edu kind cat industry own ref url skills state sections wording".split())
    assert set(snapshot) == set("date total summary sources jobs checked search full groups".split())
    search = snapshot["search"]
    assert set(search) == set("terms pages cards unique beijing previous rechecked excluded internships unverifiedType".split())
    assert all(type(search[k]) is int and search[k] >= 0 for k in search.keys() - {"rechecked", "terms"})
    assert search["internships"] + search["unverifiedType"] <= search["excluded"]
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
        assert job["wording"].keys() <= {"了解","熟悉","掌握","熟练","精通","经验或实践","可选措辞"}
        assert all(set(v) <= set(job["skills"]) and len(v) == len(set(v)) for v in job["wording"].values())
        sections = job["sections"]
        assert set(sections) == {"work", "need", "plus", "other"}
        assert all(len(terms) == len(set(terms)) for terms in sections.values())
        assert set(job["skills"]) == set().union(*sections.values()) <= vocabulary
    site_jobs = output / "jobs"
    site_jobs.mkdir(exist_ok=True)
    # 地点按区和商圈一起匹配。空值表示待核实，不为整座城市指定坐标。
    areas = json.loads((jobs / "areas.json").read_text(encoding="utf8"))
    geography = json.loads((jobs / "beijing.json").read_text(encoding="utf8"))
    assert set(geography) == {"credit", "paths", "stations"}
    # 复核过的地点索引留在源目录，公开地图只加载本次入选岗位所需的地点。
    active_locations = {j["loc"] for j in snapshot["jobs"]
                        if j["state"] == "完整 JD" and j["loc"] != "北京"}
    assert active_locations <= areas.keys(), active_locations - areas.keys()
    active_areas = {loc: areas[loc] for loc in sorted(active_locations)}
    for anchor in active_areas.values():
        if anchor is not None:
            x, y = geography["stations"][anchor] if isinstance(anchor, str) else anchor
            assert -3000 < x < 3300 and -3500 < y < 2700
    (site_jobs / "areas.json").write_text(json.dumps(active_areas, ensure_ascii=False), encoding="utf8")
    for filename in ("style.css", "app.js", "data.json", "reports.js", "reports.css",
                     "map.css", "map.js", "beijing.json", "jd-skills.css", "jd-skills.js"):
        shutil.copyfile(jobs / filename, site_jobs / filename)

    # 只将手写能力说明、项目练习与站内学习链接编入公开报告。
    lesson_names = {key[5:]: name for key, name, *_ in lessons}
    guide, tracks = {}, {}
    for line in (jobs / "guide.txt").read_text(encoding="utf8").splitlines():
        term, intro, exercise, *lesson = line.split("|")
        assert intro and exercise and term not in guide and len(lesson) <= 1
        assert not lesson or lesson[0] in lesson_names, term
        guide[term] = [intro, exercise, *lesson]
    assert guide.keys() == vocabulary, guide.keys() ^ vocabulary
    for line in (jobs / "tracks.txt").read_text(encoding="utf8").splitlines():
        if line.startswith("#"):
            key, title, intro, exercise, lesson = line[1:].split("|")
            assert key not in tracks and lesson in lesson_names
            tracks[key] = dict(title=title, intro=intro, exercise=exercise, lesson=lesson, tasks=[])
        else:
            name, detail, terms = line.split("|")
            assert set(terms.split(",")) <= vocabulary, name
            tracks[key]["tasks"].append([name, detail, terms.split(",")])
    assert tracks.keys() == {j["cat"] for j in snapshot["jobs"] if j["kind"] != "应用"} | {"应用研发"}
    assert all(track["tasks"] for track in tracks.values())
    jd_scope = dict(name="大模型、智能体与检索", categories=["大模型", "智能体", "检索与知识图谱"])
    (site_jobs / "guide.json").write_text(json.dumps(
        dict(guide=guide, tracks=tracks, lessons=lesson_names, jdScope=jd_scope), ensure_ascii=False), encoding="utf8")

    routes = {"": "岗位总览", "map": "招聘地图", "jd-skills": "JD技能",
              "skills": "技能详解", "tracks": "方向画像", "compare": "需求对比"}
    for path, label in routes.items():
        base = "../" if path else "./"
        target = site_jobs / path
        target.mkdir(exist_ok=True)
        nav = "".join(
            f'<a href="{base}{route + "/" if route else ""}"' +
            (' aria-current="page"' if route == path else '') + f'>{name}</a>'
            for route, name in routes.items())
        header = (f'<header><div class="wrap"><a class="brand" href="{base}../">Know</a>'
                  f'<span>职位分析</span><a href="{base}../resume/">个人简历</a>'
                  f'<a href="{base}../">学习地图 ↗</a></div></header>'
                  f'<nav aria-label="北京岗位分析"><div class="wrap">{nav}</div></nav>')
        template = {"": "index.html", "map": "map.html", "jd-skills": "jd-skills.html"}.get(path, "reports.html")
        content = (jobs / template).read_text(encoding="utf8")
        content = content.replace("{{header}}", header).replace("{{path}}", path).replace("{{title}}", label)
        if path == "jd-skills":
            content = build_jd_skills(content, jobs / "jd-skills.txt", snapshot, jd_scope, vocabulary)
        assert "{{" not in content, template
        (target / "index.html").write_text(content, encoding="utf8")
    (output / "index.html").write_text(page, encoding="utf8")
print(f"{len(parts)} modules / {count} topics / {len(lessons)} articles; navigation checked")

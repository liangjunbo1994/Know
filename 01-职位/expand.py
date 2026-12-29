"""将已留存的 BOSS 列表、详情和人工复核记录合并，导出本地明细与线上统计。"""
import argparse
from collections import Counter, defaultdict
import csv
import json
from pathlib import Path
import re

from analyze_jd import GROUPS, norm, section_skills


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, rows):
    if not rows:
        raise ValueError(f"没有数据可写入 {path}")
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=rows[0])
        w.writeheader()
        w.writerows(rows)


def compact(s):
    return re.sub(r"[\s·]", "", norm(s).lower()).replace("...", "")


def key(title, company, loc):
    return tuple(map(compact, (title, company, loc)))


def internship_title(title):
    # 同时提供全职入职选项的混合招聘可以保留。全职实习仍算实习。
    title = norm(title)
    if re.search(r"非实习|实习生?勿投|不招实习|实习(?:经验|经历)", title):
        return False
    if re.search(r"实习生?\s*[/、或]\s*(?:全职|社招|正式|校招)|(?:全职|社招|正式|校招)\s*[/、或]\s*实习", title):
        return False
    return bool(re.search(r"实习|(?<![a-z])intern(?:ship)?s?(?![a-z])", title, re.I))


def employment_exclusion(title, body, pay, exp):
    if internship_title(title):
        return "实习岗（职位名）"
    text = norm(body)
    # “实习经验优先”“实习生勿投”以及接受全职的招聘不构成实习要求。
    if re.search(r"要求(?:能够|可以|能)?参加实习|必须先实习|需先实习", text):
        return "实习岗（必须参加实习）"
    if re.search(r"实习\s*[/、或]\s*全职|全职\s*[/、或]\s*实习", text):
        return ""
    if re.search(r"[(【]实习生?[)】]|(?:本岗位|本职位|岗位类型|职位类型)(?:为|是|[:：])实习|"
                 r"可实习周期|实习(?:时长|要求)[:：]|(?:连续|至少)实习\s*\d+\s*个月", text):
        return "实习岗（JD 明示）"
    if pay.endswith("元/天") and exp == "未列明":
        if "在读" in text:
            return "实习岗（日薪且要求在读）"
        if not re.search(r"全职|兼职|劳务|外包|自由职业", text + title):
            return "用工性质待核实（日薪且未列经验）"
    return ""


def uid(url):
    match = re.fullmatch(r"https://(?:www|m)\.zhipin\.com/job_detail/([\w~-]+)\.html", url)
    assert match, url
    return match[1]


def load_details(folder, index):
    saved = {}
    batches = [folder.parent / "JD补采", folder]
    for p, glob in zip(batches, ("batch-*.json", "jd-*.json")):
        for path in sorted(p.glob(glob)):
            for r in read(path):
                i = uid(r["url"])
                assert i not in saved and r["city"] and not r.get("blocked")
                assert all(compact(index[i][k]) in compact(r["page"]) for k in ("title", "company")), i
                assert r["body"].strip() and not re.search("登录查看完整|登录后查看|展开全部职位描述", r["body"])
                saved[i] = r
    return saved


def company_info(index, baseline):
    # 行业仅在同一展示名只有一个已知标签时补全。所有制沿用有过核对的名称。
    sectors, owners = defaultdict(set), {}
    for j in [*index.values(), *baseline]:
        if j["industry"] not in ("", "待核实"):
            sectors[j["company"]].add(j["industry"])
    for j in baseline:
        if j["own"] != "待核实":
            owners[j["company"]] = (j["own"], j["ref"])
    for j in index.values():
        sector = sectors[j["company"]]
        j["industry"] = j["industry"] or (next(iter(sector)) if len(sector) == 1 else "待核实")
        j["own"], j["ref"] = owners.get(j["company"], ("待核实", 0))
    own = Counter(j["own"] for j in index.values())
    result = {k:own[k] for k in ("民企", "国央企", "科研院所", "待核实")}
    result["互联网"] = sum(j["industry"] == "互联网" for j in index.values())
    result["行业待核实"] = sum(j["industry"] == "待核实" for j in index.values())
    return result


def search_info(folder, index):
    groups = read(folder / "方向词.json")
    records = read(folder / "检索记录.json")
    assert Counter((r["dir"], r["k"]) for r in records) == Counter(
        (g, t) for g, terms in groups.items() for t in terms)
    cards = [r for f in sorted(folder.glob("list-*.json")) for r in read(f)]
    ids = {uid(c["url"]) for c in cards}
    pages = {c["src"] for c in cards}
    assert pages == {s["src"] for s in read(folder / "queue1.json")}
    return dict(terms=groups, pages=len(pages), cards=len(cards), unique=len(ids),
                beijing=len(index.keys() & ids), previous=len(index.keys() - ids))


def revisit(folder, local, reports):
    old = read_csv(folder.parent / "初筛核对/北京376岗筛选对照.csv")
    matches = defaultdict(list)
    for r in local:
        if r["正文"]:
            matches[key(r["职位"], r["公司"], r["工作地点"])].append(r)
    review = []
    for row in old:
        candidates = matches[key(row["职位"], row["公司"], row["工作地点"])]
        r = candidates[0] if len(candidates) == 1 else {}
        review.append({**{k:row[k] for k in ("职位","公司","工作地点","初筛结果","来源列表页")},
                       "复核":r.get("复核","待匹配"), "主方向":r.get("主方向",""),
                       "详情状态":r.get("详情状态","无唯一匹配"), "剔除原因":r.get("剔除原因",""),
                       "详情链接":r.get("详情链接","")})
    write_csv(reports / "原376岗复核.csv", review)
    missed = Counter(r["复核"] for r in review if r["初筛结果"] == "未入选")
    return {k:missed[k] for k in ("算法", "系统", "应用", "排除", "待匹配")}


def skill_table(jobs):
    groups = {term:group for group, terms in GROUPS.items() for term in terms}
    rows = []
    for kind in ("算法", "应用", "系统"):
        current = [j for j in jobs if j["state"] == "完整 JD" and j["kind"] == kind]
        for cat in ["全部方向", *dict(Counter(j["cat"] for j in current).most_common())]:
            selected = [j for j in current if cat == "全部方向" or j["cat"] == cat]
            freq = Counter(k for j in selected for k in j["skills"])
            for term, count in freq.most_common():
                by_section = {label:sum(term in j["sections"][part] for j in selected)
                              for label, part in [("岗位职责","work"), ("任职要求","need"),
                                                  ("优先项","plus"), ("其他提及","other")]}
                rows.append({"岗位类别":kind, "方向":cat, "样本数":len(selected), "技能组":groups[term],
                             "标签":term, "提及岗位数":count, "提及率":f"{count/len(selected):.1%}", **by_section})
    return rows


def export(folder, output, reports=None):
    reports = reports or folder
    reports.mkdir(parents=True, exist_ok=True)
    baseline = read(folder.parent / "JD补采/基线.json")
    review = read(folder / "复核.json")
    index = {k:j for k,j in read(folder / "职位索引.json").items() if j["loc"].startswith("北京")}
    search = search_info(folder, index)
    details = load_details(folder, index)
    assert details.keys() == review["records"].keys() <= index.keys()
    missing = set(read(folder / "未取得正文.json")) - details.keys()
    assert missing <= index.keys()
    summary = company_info(index, baseline["jobs"])
    public, local, phrases = [], [], []
    employment = Counter()
    names = {"work":"岗位职责", "need":"任职要求", "plus":"优先项", "other":"其他提及"}
    for i, j in index.items():
        assert uid(j["url"]) == i
        r, m = details.get(i), review["records"].get(i)
        state = "未读到正文" if i in missing else "待采集"
        kind, cat, reason, sections = "待补采", "", "", {}
        title = j["title"]
        if r:
            assert m["title"] == title
            full_title = re.match(r"完整职位名称[：:]([^\n]+)", r["body"])
            if full_title:
                title = full_title[1].strip()
            state = "已关闭" if r["closed"] else m.get("state", "完整 JD")
            kind, cat, reason = m["kind"], m["cat"], m["reason"]
            assert kind in ("算法","系统","应用","排除") and (kind == "排除") == bool(reason)
            if not reason:
                reason = employment_exclusion(title, r["body"], j["pay"], j["exp"])
                if reason:
                    kind, cat = "排除", ""
                    employment["internships" if reason.startswith("实习岗") else "unverifiedType"] += 1
            evidence = []
            sections = section_skills(r["body"], m.get("start","work"), m.get("needsFrom"), evidence)
            if not reason:
                fields = {k:j[k] for k in ("company","loc","pay","exp","edu","industry","own","ref","url")}
                wording = defaultdict(set)
                for part, term, cues, phrase in evidence:
                    for cue in cues:
                        wording[cue].add(term)
                    phrases.append({"公司":j["company"], "职位":title, "岗位类型":kind, "主方向":cat, "详情状态":state,
                                    "技能":term, "所在段落":names[part], "邻近措辞":"、".join(cues),
                                    "正文短句（已规范空白和全角字符）":phrase, "详情链接":j["url"]})
                public.append(dict(title=title, **fields, kind=kind, cat=cat, state=state,
                                   wording={k:sorted(v) for k,v in wording.items()},
                                   skills=sorted(set().union(*sections.values())), sections=sections))
        local.append({"详情ID":i,"职位":j["title"],"公司":j["company"],"工作地点":j["loc"],
                      "标示薪资":j["pay"],"经验":j["exp"],"学历":j["edu"],"行业":j["industry"],"单位性质":j["own"],
                      "复核":kind,"主方向":cat,"剔除原因":reason,"详情状态":state,
                      "来源列表关联词":"、".join(j["keys"]),"来源列表":" ".join(j["links"]),"详情链接":j["url"],
                      "正文":r["body"] if r else "",**{label:"、".join(sections.get(part,[])) for part,label in
                      [("work","职责技术"),("need","要求技术"),("plus","优先技术"),("other","其他提及")]}})
    search["rechecked"] = revisit(folder, local, reports)
    search["excluded"] = len(details) - len(public)
    search["internships"] = employment["internships"]
    search["unverifiedType"] = employment["unverifiedType"]
    write_csv(reports / "技能原句核对.csv", phrases)
    write_csv(reports / "分方向技能统计.csv", skill_table(public))
    write_csv(reports / "北京岗位JD核对表.csv", local)
    write_csv(reports / "待补采.csv", [r for r in local if not r["正文"] and not internship_title(r["职位"])])
    write_csv(reports / "已剔除.csv", [r for r in local if r["剔除原因"]])
    if employment["unverifiedType"]:
        write_csv(reports / "用工性质待核实.csv", [r for r in local if r["剔除原因"].startswith("用工性质待核实")])
    snapshot = dict(date=baseline["date"], checked=review["date"], total=len(index), full=len(details),
                    search=search, summary=summary, sources=baseline["sources"], jobs=public,
                    groups={name:list(terms) for name,terms in GROUPS.items()})
    output.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2)+"\n", encoding="utf8")
    print(len(index),len(details),summary,search["rechecked"])
    for kind in ("算法","应用","系统"):
        group = [j for j in public if j["kind"] == kind]
        current = [j for j in group if j["state"] == "完整 JD"]
        print(kind, Counter(j["state"] for j in group), Counter(j["cat"] for j in current))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1]/"web/jobs/data.json")
    parser.add_argument("--reports", type=Path, help="另存本地表格，保留原批次")
    args = parser.parse_args()
    export(args.folder, args.output, args.reports)

"""将本地留存的职位正文转换为去重的技能统计。只输出白名单字段到网站。"""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path
import re
import unicodedata

# 词典按用途分组。相关方法与上位概念允许交叉，同一标签每岗只计一次。
GROUPS = {
    "模型训练与对齐": {
        "QLoRA": "qlora", "数据标注": "数据标注|标注(?:数据|规范|质量|工具|体系)|样本标注|人工标注",
        "数据质量": "数据质量|样本质量|语料质量|数据质检|数据去重|标注质量|数据配比|语料配比",
        "实验设计": "实验设计|设计.{0,4}实验|消融|对照实验|对比实验|实验对比|ablation",
        "错误分析": "bad[ -]?cases?|错误分析|错例|失败案例|失败样本|误差分析|问题归因|效果归因|失败归因|劣化分析",
        "评测集与指标": "评测集|测试集|验证集|评估集|评测数据|评价指标|评估指标|评测指标|指标体系|评测体系|评估体系|benchmark[s]?",
        "Transformer": "transformers?", "MoE": "moe|混合专家", "预训练": "预训练|pre[- ]?train(?:ing)?|cpt",
        "后训练": "后训练|post[- ]?train(?:ing)?", "微调": "微调|精调|fine[- ]?tun(?:e|ing)|sft|q?lora",
        "SFT": "sft|指令微调|有监督微调|监督式微调", "LoRA": "q?lora", "蒸馏": "蒸馏|distillation",
        "注意力机制": "注意力机制|attention|flash[ -]?attention|自注意力|多头注意力",
        "合成数据": "合成数据|数据合成|synthetic data", "指令构造": "指令(?:数据|构造|生成)|instruction data",
        "强化学习": "强化学习|rl|rlhf|rlvr|grpo|ppo|reinforcement learning",
        "RLHF": "rlhf|人类反馈强化学习", "DPO": "dpo|直接偏好优化", "GRPO": "grpo", "PPO": "ppo", "RLVR": "rlvr",
        "偏好对齐": "偏好对齐|偏好优化|dpo|rlhf", "奖励模型": "奖励模型|reward model(?:ing)?",
        "评测与评估": "评测|评估|benchmark(?:s)?|evaluation", "数据构建": "数据.{0,5}(?:标注|合成|构建|采集|生产)|合成数据|数据集建设",
        "数据清洗": "数据清洗|清洗数据|语料清洗", "长上下文": "长上下文|长文本|long context",
    },
    "智能体与编排": {
        "多轮对话": "多轮(?:交互|对话|会话)|对话状态|multi[- ]turn",
        "意图识别": "意图(?:识别|理解|分类|分析)|query理解|query解析|查询理解",
        "智能体评测": "(?:agent|智能体).{0,6}(?:评测|评估|评价)|(?:评测|评估).{0,4}(?:agent|智能体)|任务成功率",
        "Harness": "harness", "CoT": "cot|思维链|chain of thought", "Agent Skills": "agent skills?|技能编排",
        "提示词": "提示词|提示工程|prompts?|prompting", "工具调用": "工具调用|调用工具|(?:function|tool)[ -]?(?:call(?:ing|s)?|use)|函数调用",
        "任务规划": "任务(?:拆解|规划|分解)|自主规划|planning|多步规划", "记忆机制": "记忆(?:机制|管理|模块|系统|能力)|[长短]期记忆|memory|memories",
        "多智能体": "多智能体|多 *agent|multi[- ]?agents?", "工作流": "工作流|work[ -]?flows?|任务编排|流程编排",
        "上下文工程": "上下文(?:工程|管理|压缩)|context (?:management|engineering)",
        "MCP": "mcp|model context protocol", "ReAct": "(?-i:ReAct)", "A2A": "a2a",
        "LangChain": "langchain", "LangGraph": "langgraph", "LlamaIndex": "llamaindex", "AutoGen": "autogen",
        "CrewAI": "crewai", "Dify": "dify", "Coze": "coze|扣子", "Computer Use": "(?:computer|browser)[ -]?use|gui agent",
    },
    "检索与知识系统": {
        "信息抽取": "信息抽取|实体(?:识别|抽取)|关系抽取|知识抽取|ner",
        "文档解析": "文档(?:解析|切分|分块|理解)|chunking|document parsing",
        "语义检索": "语义(?:召回|检索|搜索)|semantic (?:search|retrieval)",
        "RAG": "rag|graphrag|检索增强|检索式增强|retrieval[- ]augmented", "GraphRAG": "graph[ -]?rag",
        "知识图谱": "知识图谱|knowledge graphs?", "知识库": "知识库|knowledge base",
        "检索与搜索": "检索|搜索|retrieval|search", "向量检索": "向量(?:搜索|检索|召回)|稠密检索|dense retrieval",
        "向量数据库": "向量(?:数据)?库|vector database|milvus|faiss|chroma(?:db)?|qdrant|pinecone",
        "Embedding": "embeddings?|向量表示|文本向量化", "混合检索": "混合检索|混合召回|hybrid search",
        "重排序": "重排|re[- ]?rank(?:er|ing)?", "BM25": "bm25", "FAISS": "faiss", "Milvus": "milvus",
        "Elasticsearch": "elasticsearch|elastic search", "Neo4j": "neo4j",
    },
    "推理与系统": {
        "显存与内存": "显存|显存占用|内存优化|内存复用|显存管理|内存占用",
        "吞吐与延迟": "吞吐|时延|延迟|低延时|latency|throughput|ttft|tpot|qps",
        "通信优化": "集合通信|通信优化|优化通信|通信开销|通信性能|通信瓶颈|通信效率|all[ -]?reduce",
        "编译优化": "编译器|编译优化|图优化|编译加速|mlir|tvm|torch[ .]compile",
        "veRL": "verl", "训练框架": "训练框架|megatron|deepspeed|fsdp", "推理框架": "推理框架|vllm|sglang|tensorrt",
        "分布式训练": "分布式.{0,5}训练|多机多卡|多卡训练|并行训练|训练并行|distributed training",
        "推理优化": "推理.{0,4}(?:优化|加速)|模型加速|inference optimization", "量化压缩": "模型压缩|(?:模型|权重|低比特|推理|混合精度)量化|量化(?:感知|压缩|剪枝|技术|部署)|qat|ptq|int[48]|quantization|smoothquant",
        "部署": "部署|deployment|serving", "并行计算": "并行计算|张量并行|流水线并行|数据并行|tensor parallel|pipeline parallel",
        "算子优化": "算子(?:开发|库|优化|融合|调优|加速|实现)|(?:优化|开发).{0,4}算子|kernel (?:development|optimization)",
        "混合精度": "混合精度|低精度训练|mixed precision|fp16|bf16|fp8", "NCCL": "nccl",
        "FlashAttention": "flash[ -]?attention[0-9]*", "Ray": "ray", "DDP": "ddp",
        "CUDA": "cuda", "DeepSpeed": "deepspeed", "Megatron": "megatron(?:-lm)?", "FSDP": "fsdp",
        "vLLM": "vllm", "SGLang": "sglang", "TensorRT": "tensorrt(?:-llm)?", "KV Cache": "kv[ -]?cache",
        "Triton": "triton", "Docker": "docker", "Kubernetes": "kubernetes|k8s", "ONNX": "onnx(?:runtime)?",
    },
    "数据挖掘与建模": {
        "因果推断": "因果推断|因果推理|causal inference|uplift",
        "点击与转化预估": "ctr|cvr|ctcvr|点击率预估|转化率预估",
        "召回": "召回|recall", "排序": "粗排|精排|重排|排序|ranking",
        "GBDT": "gbdt|梯度提升树", "随机森林": "随机森林|random forest", "SVM": "svm|支持向量机",
        "异常检测": "异常检测|异常识别|anomaly detection",
        "数据分析": "数据分析|data analysis", "数据处理": "数据处理|数据预处理|数据加工",
        "特征工程": "特征工程|特征构建|特征提取|feature engineering", "推荐与排序": "推荐(?:系统|算法|模型|排序|策略)|排序模型|精排|粗排|推荐召回",
        "用户画像": "用户画像|人群画像", "时序建模": "时序|时间序列|time series", "聚类": "聚类|k-?means|clustering",
        "分类": "分类(?:算法|模型|任务|问题)|文本分类|图像分类|多分类|二分类", "回归模型": "逻辑回归|线性回归|回归模型|logistic regression",
        "统计分析": "统计分析|统计学|统计建模|概率统计|数理统计", "A/B 测试": "a/?b[ -]?(?:test(?:ing)?|实验|测试)",
        "XGBoost": "xgboost|xgb", "LightGBM": "lightgbm|lgbm", "Spark": "spark|pyspark",
        "Hive": "hive", "Flink": "flink", "Hadoop": "hadoop", "Kafka": "kafka", "MySQL": "mysql", "Redis": "redis",
    },
    "感知与多模态": {
        "世界模型": "世界模型|world models?", "路径与轨迹规划": "(?:路径|轨迹|运动)规划|motion planning",
        "Sim2Real": "sim[ -]?(?:2|to)[ -]?real|仿真到现实", "SLAM": "slam",
        "三维重建": "三维重建|3d *重建|3d reconstruction", "OCR": "ocr|文字识别",
        "视觉": "视觉|cv|图像(?:处理|理解|检测|识别|分割)|目标检测|ocr", "自然语言处理": "自然语言处理|nlp",
        "多模态": "多模态|vlms?|mllms?|vla|图文理解|multimodal", "VLM": "vlms?|视觉语言模型", "VLA": "vla|视觉语言动作",
        "目标检测": "目标检测|object detection|yolo[v0-9]*", "语义分割": "语义分割|实例分割|图像分割", "语音处理": "语音(?:合成|识别|处理|生成)|asr|tts",
        "扩散模型": "扩散模型|diffusion", "模仿学习": "模仿学习|imitation learning", "BEV": "bev",
        "CNN": "cnn|卷积神经网络", "LSTM": "lstm", "BERT": "bert", "GNN": "gnn|图神经网络", "CLIP": "clip",
    },
    "语言与基础工具": {
        "Python": "python[23]?", "C++": r"c\+\+|cpp", "Java": "java", "Go": "golang|go", "SQL": "sql|hive sql|hivesql",
        "PyTorch": "pytorch|torch", "TensorFlow": "tensorflow|tensor flow", "Pandas": "pandas", "NumPy": "numpy",
        "Scikit-learn": "scikit[ -]?learn|sklearn", "Linux": "linux", "Git": "git", "FastAPI": "fastapi", "OpenCV": "opencv",
    },
    "工程与业务实践": {
        "数据结构与算法": "数据结构|算法基础|算法功底|基础算法|算法设计能力|常用算法|算法与编程",
        "数学基础": "数学基础|数学功底|数学理论|概率论|概率统计|线性代数|数理统计|优化理论|最优化|数学建模",
        "编码与工程能力": "编程(?:能力|基础|功底|经验)|编码(?:能力|基础|功底|习惯|规范)|工程(?:化)?(?:能力|基础|功底)|代码(?:质量|能力|规范)",
        "线上监控": "监控|线上观测|可观测|埋点|链路追踪|日志分析",
        "稳定性与容错": "稳定性|容错|故障恢复|容灾|限流|重试|降级|高可用|异常恢复",
        "成本优化": "降本|降低.{0,8}成本|节约.{0,8}成本|成本.{0,5}(?:优化|控制|降低|分析|治理|管理)|优化.{0,8}成本",
        "项目与实战经验": "落地经验|落地案例|落地项目|上线经验|项目经验|项目经历|项目实践|项目实战|实战经验|生产环境经验",
        "需求分析": "需求分析|需求理解|业务理解|理解业务|业务需求|业务痛点|需求拆解|问题抽象",
        "沟通协作": "沟通|跨团队|跨部门|团队合作|团队协作|协作能力|协调能力|协同能力|协作精神",
    },
    "研究与成果": {
        "论文与会议": "论文|顶会|顶刊|学术会议|国际会议|学术期刊|neurips|iclr|icml|cvpr|iccv|emnlp|eccv",
        "方法复现": "复现|复刻.{0,4}(?:模型|论文)|重现.{0,4}论文",
        "开源参与": "开源贡献|开源社区.{0,8}贡献|开源项目.{0,10}(?:贡献|维护|提交)|参与.{0,6}开源项目|开源作品|开源项目经验|开源项目经历|贡献.{0,6}开源|开源社区经历",
        "竞赛经历": "竞赛|算法比赛|算法大赛|建模比赛|kaggle|acm|icpc|天池大赛",
        "英语能力": "英语|英文(?:文献|论文|资料|能力|阅读|读写|技术|文档|水平|沟通)|阅读英文",
    },
    "方向词": {
        "大模型": "大模型|大语言模型|大规模语言模型|m?llms?|大视觉语言模型|large language models?",
        "智能体": "智能体|agents?|agentic|multiagents?", "深度学习": "深度学习|deep learning", "机器学习": "机器学习|ml|machine learning",
        "自动驾驶": "自动驾驶|智能驾驶|辅助驾驶|智驾", "具身智能": "具身智能|embodied ai", "数据挖掘": "数据挖掘|data mining",
    },
}

def compile_term(pattern):
    # 只对拉丁字符加词边界，允许汉字紧贴英文技术名。
    terms = []
    for part in re.split(r"\|(?![^()]*\))", pattern):
        if part[0].isascii() and not re.search("[一-龥]", part):
            part = "(?<![a-z0-9])(?:" + part + ")(?![a-z0-9])"
        terms.append(part)
    return re.compile("|".join(terms), re.I)

PATTERNS = {k: compile_term(p) for group in GROUPS.values() for k,p in group.items()}

def norm(s):
    s = unicodedata.normalize("NFKC", s).replace("〖","【").replace("〗","】")
    s = re.sub("[\u200b-\u200f\ufeff]", "", s)
    return re.sub(r"(?<=[一-龥]) +(?=[一-龥])", "", s).strip()

def wording_hits(clause, terms):
    # 仅记录邻近措辞。并列技能可共用动词，不能据此判定熟练度或硬门槛。
    for part in re.split(r"[,!?。•]", clause):
        for term in sorted(terms):
            match = PATTERNS[term].search(part)
            if not match:
                continue
            cues = []
            prefix = part[max(0, match.start()-40):match.start()]
            verbs = re.findall("精通|熟练(?:掌握|使用|运用)?|熟悉|掌握|了解", prefix)
            if verbs:
                cues.append(verbs[-1][:2])
            if re.search("经验|经历|案例|实战|实践", part):
                cues.append("经验或实践")
            if re.search("至少[一1][种门个项款]|任一|任选|任意[一1][种门个项款]|其中[一1][种门个项款]|[一1][种门个项款]以上|其中之一", part):
                cues.append("可选措辞")
            if cues:
                yield term, cues, part


def section_skills(body, start="work", needs_from=None, evidence=None):
    sections = {"work":set(), "need":set(), "plus":set(), "other":set()}
    part = start
    # 详情可能把职责与要求拼在同一行，先还原明确的段落边界。
    body = re.sub(r"(?<=[。；; ])(?=(?:任职要求|岗位要求|职位要求|任职资格|工作职责|岗位职责|加分项)[：: ])", "\n", body)
    for raw in body.splitlines():
        line = norm(raw)
        if not line:
            continue
        key = re.sub(r"^[^\w一-龥]*[(（【]?[一二三四五六七八九十0-9]*[.、)）】 :]*", "", line)
        if (needs_from and line.startswith(needs_from)) or re.match(r"我们在找|我们需要这样的你|我们期待怎样的你|我们希望您具备|如果你是这样的人|核心要求|必备技能|教育背景|技术能力$|核心技能|(?:任职|职位|岗位|应聘|资质|技能|能力|素质|基本|招聘|硬性|技术|人员|专业)(?:条件|资格|要求)|我们希望你具备|我们希望你|任职门槛|你需要具备|你需要有|要求(?:[:：]|$)|软素质", key):
            part = "need"
        elif re.match(r"(?:岗位|工作|职位|主要|核心|你的)(?:职责|内容|描述)|职责(?:[:：]|$)", key):
            part = "work"
        elif re.match(r"(?:优先)?加分|以下经验会加分|优先条件|优先考虑[:：]|具备以下.{0,6}优先|bonus|nice.to.have", key, re.I):
            part = "plus"
        elif re.match(r"岗位亮点|岗位优势|福利待遇|公司介绍|我们提供|部门介绍|申报材料|关于我们|团队介绍|关于团队|加入我们|公司简介|联系方式",key):
            part = "other"
        for clause in re.split(r"[;；。]|,(?=(?:熟悉|有|具备|对|了解)[^,;。]{0,48}(?:优先|加分|更佳))",line):
            dest = "plus" if re.search("优先|加分|更佳",clause) else part
            terms = {k for k,p in PATTERNS.items() if p.search(clause)}
            sections[dest].update(terms)
            if evidence is not None:
                evidence.extend((dest, term, words, phrase) for term, words, phrase in wording_hits(clause, terms))
    return {k:sorted(v) for k,v in sections.items()}

def export(folder, output):
    baseline = json.loads((folder/"基线.json").read_text(encoding="utf8"))
    jobs = baseline.pop("jobs")
    review = json.loads((folder/"核对.json").read_text(encoding="utf8"))
    rows, ids = {}, set()
    for path in sorted(folder.glob("batch-*.json")):
        for r in json.loads(path.read_text(encoding="utf8")):
            i, link = r["i"],r["url"]
            assert 0 <= i < len(jobs) and i not in rows and r["city"] and not r["blocked"]
            assert re.fullmatch(r"https://(?:www|m)\.zhipin\.com/job_detail/[\w~-]+\.html",link)
            assert link.split("/")[-1] not in ids
            ids.add(link.split("/")[-1])
            compact = lambda s: re.sub(r"\s+", "", norm(s)).lower()
            assert all(compact(jobs[i][field]).rstrip(".") in compact(r["page"]) for field in ("title","company")),i
            assert r["body"].strip() and not re.search("登录查看完整|登录后查看|展开全部职位描述", r["body"])
            rows[i]=r

    public, local = [], []
    for i,old in enumerate(jobs):
        j = {k:old[k] for k in ("title","company","loc","pay","exp","edu","kind","cat","industry","own","ref","url","skills")}
        override=review["records"].get(str(i),{})
        reason=override.get("exclude","")
        if override:
            assert i in rows and override["title"]==j["title"]
            for k in ("kind","cat"):
                if k in override:
                    j[k]=override[k]
        row=rows.get(i)
        state="仅摘要"
        if row:
            state="已关闭" if row["closed"] else override.get("state","完整 JD")
            j["url"]=row["url"]
            sections=section_skills(row["body"],override.get("start","work"),override.get("needsFrom"))
            j["sections"]=sections
            j["skills"]=sorted(set().union(*sections.values()))
        j["state"]=state
        if not reason:
            public.append(j)
        local.append({"序号":i+1,"职位":j["title"],"公司":j["company"],"工作地点":j["loc"],"标示薪资":j["pay"],
                      "经验":j["exp"],"学历":j["edu"],"初筛岗位":old["kind"],"复核":reason or j["kind"],"主方向":j["cat"],
                      "详情状态":state if row else "未能唯一匹配","来源列表":old["url"],"详情链接":row["url"] if row else "",
                      "正文":row["body"] if row else "",**{name:"、".join(j.get("sections",{}).get(k,[])) for k,name in
                      [("work","职责技术"),("need","要求技术"),("plus","优先技术"),("other","其他提及")]}})
    for label,values in [("北京岗位JD核对表",local),("待补采",[v for v in local if not v["正文"]])]:
        with (folder/(label+".csv")).open("w", newline="",encoding="utf-8-sig") as f:
            writer=csv.DictWriter(f,fieldnames=local[0])
            writer.writeheader()
            writer.writerows(values)
    baseline.update(jobs=public, checked=review["date"], candidates=len(jobs), full=len(rows),
                    groups={name:list(terms) for name,terms in GROUPS.items()})
    output.write_text(json.dumps(baseline,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    for group in ("算法","应用"):
        include=[j for j in public if j["kind"]==group]
        current=[j for j in include if j["state"]=="完整 JD"]
        print(group,Counter(j["state"] for j in include),Counter(j["cat"] for j in current),
              Counter(k for j in current for k in j["skills"]).most_common(15))

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder",type=Path)
    parser.add_argument("--output",type=Path,required=True,help="旧版数据归档路径")
    args=parser.parse_args()
    export(args.folder,args.output)

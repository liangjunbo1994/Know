# Know · 职位、学习与简历

1. [北京算法岗位观察](https://liangjunbo1994.github.io/Know/jobs/) · [职位样本说明](01-职位/README.md)
2. [学习](02-学习/) · 深度学习与智能系统学习地图和正文
3. [个人简历](https://liangjunbo1994.github.io/Know/resume/) · [版本说明](03-简历/README.md)

## 学习地图

[在线阅读](https://liangjunbo1994.github.io/Know/) · [Markdown 总纲](02-学习/深度学习与智能系统学习地图.md)

00–02 与 04 共 35 篇正文，带链接的专题可阅读，从[第一篇](https://liangjunbo1994.github.io/Know/#read-00-01)开始，或直接进入[大语言模型](https://liangjunbo1994.github.io/Know/#m04)。其余专题为学习大纲。

[计算机视觉](https://liangjunbo1994.github.io/Know/#m02) 收录 13 个任务，每篇选 3–4 个代表模型。成绩引用原论文的评测设置，反映发表时的水平。

大模型工程师直通路线按 04 → 06 → 07 → 05 学习，系统主线按 00 → 01 → 03 → 04 → 06 → 07，视觉与具身线按 02 → 05 → 08。结构与维护守则见 [AGENTS.md](AGENTS.md)。[深度学习基础](https://liangjunbo1994.github.io/Know/#m01) 共四篇，依次讲学习原理、信息传递、Transformer 的完整计算和训练诊断。文件编号用于保持链接稳定，阅读顺序以总纲为准。

新增正文放在 `02-学习/` 下的对应模块目录，文件名使用固定编号加专题名（如 `02-现代网络结构.md`），一级标题与专题名一致。保留已有编号以兼容书签。

使用 Python 3.10+ 安装 `python3 -m pip install -r web/requirements.txt`，运行 `python3 web/build.py --site`，然后打开 `index.html`。

推送至 main 后，GitHub Actions 从总纲与网页模板重新生成页面，将学习首页、北京算法岗位分析页和公开简历发布到 GitHub Pages。

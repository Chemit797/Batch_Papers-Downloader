# 📚 Batch Papers Downloader

> Claude Code / Codex Skill — 从 DOI、RIS、BibTeX 或 CSV 批量查找、下载并验证学术论文 PDF

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Claude Code Skill](https://img.shields.io/badge/Claude%20Code-Skill-blue)](https://claude.ai/code)
[![Codex Skill](https://img.shields.io/badge/Codex-Skill-111111)](https://openai.com/codex/)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933)](https://nodejs.org/)
[![Test](https://github.com/Chemit797/Batch_Papers-Downloader/actions/workflows/test.yml/badge.svg)](https://github.com/Chemit797/Batch_Papers-Downloader/actions/workflows/test.yml)

## 是什么？

这是一个用于批量获取学术论文 PDF 的 Agent Skill。用户提供一个或多个 DOI，或者提供包含 DOI 的 RIS、BibTeX、CSV、文本文件后，Skill 按固定顺序处理：

```text
公开来源 → 用户授权的 Sci-Hub → 可选机构访问 → 人工处理
```

四个阶段各自负责不同情况：

| 阶段 | 方法 | 是否自动 | 说明 |
|:---|:---|:---:|:---|
| 1 | OpenAlex / Crossref / Unpaywall | ✅ | 优先查找公开、合法的 PDF 候选 |
| 2 | Sci-Hub | ⚠️ 需授权 | 只处理公开来源失败的 DOI |
| 3 | 学校 VPN / CARSI / 机构代理 | ⚠️ 需用户操作 | 用户自行连接和登录，Skill 使用已认证浏览器 |
| 4 | 人工获取 | 👤 | 图书馆传递、联系作者或其他人工渠道 |

下载成功不是根据扩展名判断。每个文件都必须通过 PDF 文件头、最低大小和 SHA-256 检查后，才会写入成功状态。

## 核心特点

| 能力 | 实现方式 |
|:---|:---|
| 多种输入 | 从 DOI、RIS、BibTeX、CSV 和普通文本中提取 DOI |
| DOI 清洗 | 去除 DOI URL 前缀、解码 URL 编码、保留合法旧式 DOI 标点 |
| 公开来源优先 | 查询 OpenAlex、Crossref；提供邮箱时增加 Unpaywall |
| Sci-Hub 兜底 | 显式授权后尝试镜像、解析 PDF 链接并限速 |
| PDF 验证 | 检查 `%PDF-`、文件大小并计算 SHA-256 |
| 断点续传 | 每篇处理后更新 `progress.json` 和 `progress.csv` |
| 防止误报 | CAPTCHA、403、HTML 错误页和过小文件都不会计为成功 |
| 机构访问回写 | VPN 或人工下载的 PDF 可验证后导入统一进度 |

## 工作流程

```text
用户提供 DOI / RIS / BibTeX / CSV
                 │
                 ▼
        提取、清洗并去重 DOI
                 │
                 ▼
     OpenAlex / Crossref / Unpaywall
                 │
          ┌──────┴──────┐
          │             │
      找到 PDF       未找到 PDF
          │             │
          ▼             ▼
   验证并保存      是否已授权 Sci-Hub？
                        │
                 ┌──────┴──────┐
                 │             │
               是             否
                 │             │
                 ▼             ▼
          尝试 Sci-Hub    等待用户决定
                 │
          ┌──────┴──────┐
          │             │
        成功            失败
          │             │
          ▼             ▼
     验证并保存    询问是否使用机构访问
                        │
                 VPN / CARSI / 手动
```

采用这个顺序是因为公开来源和 Sci-Hub 不依赖学校认证；不同学校的 VPN、WebVPN、CARSI 和数据库订阅差异很大，更适合作为后置的交互式兜底。

## 安装

> [!IMPORTANT]
> 必须安装完整仓库，不能只复制 `SKILL.md`。Skill 会调用 `scripts/` 中的下载器。

### Claude Code

```bash
git clone https://github.com/Chemit797/Batch_Papers-Downloader.git \
  ~/.claude/skills/literature-download
cd ~/.claude/skills/literature-download
npm install
```

### Codex

```bash
git clone https://github.com/Chemit797/Batch_Papers-Downloader.git \
  ~/.codex/skills/literature-download
cd ~/.codex/skills/literature-download
npm install
```

### 项目级使用

```bash
git clone https://github.com/Chemit797/Batch_Papers-Downloader.git
cd Batch_Papers-Downloader
npm install
```

运行环境要求：

- Node.js 20 或更高版本
- 能够访问所选文献 API 和下载来源
- 仅在机构访问阶段需要用户自己的 VPN、CARSI 或图书馆登录

## 使用

### 在 Agent 中使用

直接描述任务即可：

> 帮我下载 `papers.ris` 里的论文，先查公开来源，失败后可以使用 Sci-Hub。

也可以只允许公开来源：

> 帮我下载这些 DOI，只使用公开可访问的 PDF，不要使用 Sci-Hub。

如果用户没有明确允许 Sci-Hub，Skill 会在公开来源处理完成后询问一次，不会静默启用。

### 输入格式

| 格式 | 示例来源 | 处理方式 |
|:---|:---|:---|
| DOI | `10.1371/journal.pone.0000308` | 使用 `--doi` 直接处理 |
| `.txt` | 每行一个 DOI | 扫描并去重 DOI |
| `.ris` | PubMed、Web of Science、Scopus、EndNote | 提取 RIS 中的 DOI |
| `.bib` | Zotero、Mendeley、Google Scholar | 提取 BibTeX 中的 DOI |
| `.csv` | 自建论文列表 | 从任意文本列提取 DOI |

## 命令行用法

### 1. 查询公开来源

文件输入：

```bash
node scripts/download_papers.js \
  --input papers.ris \
  --output ./papers \
  --stage oa
```

单个 DOI：

```bash
node scripts/download_papers.js \
  --doi 10.1371/journal.pone.0000308 \
  --output ./papers \
  --stage oa
```

添加 API 联系邮箱后会启用 Unpaywall，并进入 OpenAlex polite pool：

```bash
node scripts/download_papers.js \
  --input papers.txt \
  --output ./papers \
  --stage oa \
  --email researcher@example.edu
```

### 2. 尝试 Sci-Hub

公开来源阶段完成后，对 `oa_unavailable` 项目继续处理：

```bash
node scripts/download_papers.js \
  --output ./papers \
  --stage scihub \
  --allow-scihub
```

`--allow-scihub` 是必需的本次运行授权。需要更换镜像时：

```bash
node scripts/download_papers.js \
  --output ./papers \
  --stage scihub \
  --allow-scihub \
  --scihub-mirror https://example-mirror.invalid
```

可重复提供 `--scihub-mirror`。下载器会依次尝试，并在不同论文之间默认等待 5 秒。

### 3. 使用机构访问

Sci-Hub 阶段失败后，论文状态会变为 `awaiting_institution`。此时 Skill 会询问用户是否继续：

1. 用户自己连接学校 VPN、CARSI 或机构代理。
2. 用户自己在浏览器完成登录。
3. 用户确认登录完成后，Skill 才访问出版商页面。
4. 先测试同一出版商的一篇论文，再继续处理其他论文。
5. 遇到 CAPTCHA 或重新登录页面时暂停，让用户操作。

Skill 不应索取、保存或输出 VPN 密码、Cookie、令牌和浏览器配置文件。

机构 PDF 下载后，将其导入统一进度：

```bash
node scripts/download_papers.js \
  --output ./papers \
  --doi 10.xxxx/example \
  --import-file ./downloaded.pdf \
  --method vpn
```

人工获得的 PDF 使用 `--method manual`。

## 输出文件

```text
papers/
├── 001_Paper title.pdf       # 验证通过的 PDF
├── 002_Another paper.pdf
├── progress.json             # 程序使用的断点续传状态
├── progress.csv              # 便于查看和筛选的结果表
└── unresolved-dois.txt       # 尚未下载成功的 DOI
```

### 状态说明

| 状态 | 含义 | 下一步 |
|:---|:---|:---|
| `pending` | 尚未处理 | 执行公开来源阶段 |
| `oa_unavailable` | 公开来源没有返回有效 PDF | 询问或执行 Sci-Hub 阶段 |
| `downloaded_oa` | 已从公开来源下载并验证 | 无需处理 |
| `downloaded_scihub` | 已从用户授权的 Sci-Hub 阶段下载并验证 | 无需处理 |
| `awaiting_institution` | 前两个阶段失败 | 询问用户是否使用机构访问 |
| `downloaded_vpn` | 机构访问 PDF 已验证并导入 | 无需处理 |
| `downloaded_manual` | 人工获取的 PDF 已验证并导入 | 无需处理 |

### PDF 验证

| 检查 | 目的 |
|:---|:---|
| HTTP 状态 | 排除明显的网络错误 |
| 最大文件大小 | 防止异常响应耗尽内存 |
| 最低 5 KB | 排除过小的错误页和截断文件 |
| `%PDF-` 文件头 | 排除伪装成 `.pdf` 的 HTML 页面 |
| SHA-256 | 记录文件内容指纹 |

## 断点续传

下载器在每篇论文处理后立即更新进度。重复运行同一个输出目录时：

- 已成功下载的论文会跳过。
- `oa_unavailable` 可以进入 Sci-Hub 阶段。
- 使用新镜像时可以重新执行 Sci-Hub 阶段。
- 需要重新查询公开来源时添加 `--retry`。

下载器只读取指定输出目录中的 `progress.json`，不会扫描其他本地目录或擅自认领已有 PDF。

## 项目结构

```text
Batch_Papers-Downloader/
├── SKILL.md                       # Agent 执行流程和约束
├── README.md                      # 项目说明
├── package.json                   # Node.js 依赖和测试命令
├── agents/
│   └── openai.yaml                # Codex Skill 界面元数据
├── scripts/
│   ├── download_papers.js         # 统一 CLI 入口
│   └── lib/
│       ├── doi.js                 # DOI 清洗和提取
│       ├── input.js               # 输入文件处理
│       ├── pdf.js                 # 下载和 PDF 验证
│       ├── progress.js            # JSON/CSV 进度管理
│       ├── resolvers.js           # OpenAlex/Crossref/Unpaywall
│       └── scihub.js              # Sci-Hub 页面解析
├── references/
│   └── institutional-access.md    # 机构浏览器访问规范
├── templates/
│   ├── doi_list.txt               # DOI 输入示例
│   └── progress.csv               # 状态表结构示例
├── examples/
│   └── sample-output.md           # 示例汇总输出
└── test/                           # 自动化测试
```

## 为什么不用 VPN 作为第二步？

不同机构的访问方式差异很大：

- 有些学校使用系统 VPN，有些使用 WebVPN 或 CARSI。
- 同一学校对不同出版商的订阅范围也不同。
- 登录页面、二次验证、Cookie 有效期和 PDF 按钮都可能变化。
- CAPTCHA 和重新认证通常必须由用户处理。

因此，先完成不依赖学校认证的公开来源和 Sci-Hub 阶段，再让用户决定是否启用机构访问，通常更省时间。

## 常见问题

**Q：会自动使用 Sci-Hub 吗？**

不会静默使用。用户需要在当前任务中明确允许，命令行也必须包含 `--allow-scihub`。

**Q：必须提供学校 VPN 账号吗？**

不需要，也不应该提供。用户只需自己连接 VPN 并完成浏览器登录。

**Q：为什么有些公开论文仍然下载失败？**

OpenAlex 或 Crossref 给出的 PDF 地址也可能返回 403、要求浏览器 Cookie，或者已经失效。下载器会把这种情况保留为失败，不会将错误页误报成 PDF。

**Q：支持中文论文吗？**

可以提取包含 DOI 的中文文献记录，但公开 API 和 Sci-Hub 对部分中文期刊覆盖有限。CNKI、万方、维普等通常需要用户自己的授权访问。

**Q：成功率是多少？**

无法给出对所有学科都可信的固定比例。结果取决于年份、学科、开放获取情况、Sci-Hub 镜像状态以及用户所在机构的订阅范围。

**Q：为什么使用 `progress.json`，同时还生成 CSV？**

JSON 用于保存结构化程序状态，CSV 用于人工查看、筛选和统计。两者由下载器同步生成。

## 测试

```bash
npm ci
npm test
npm run check
```

GitHub Actions 会在 Node.js 20 和 22 上运行测试。测试覆盖 DOI 清洗、PDF 校验、公开来源合并、Sci-Hub HTML 解析、状态选择和进度持久化。

## 使用边界

- OpenAlex、Crossref、Unpaywall 只负责提供元数据或公开候选地址，不保证每个链接都能直接下载。
- Sci-Hub 镜像可能失效、被阻断或出现 CAPTCHA。
- 机构访问只应使用用户已有的合法账号和订阅权限。
- 使用者应自行确认所在地区法律、学校规定和数据库许可条款。

## 贡献

欢迎提交 Issue 和 PR，特别是：

- 新的公开全文来源解析器
- Sci-Hub 页面结构兼容性修复
- DOI 边界格式和旧式 DOI 测试样例
- PDF 验证和断点续传改进
- Claude Code / Codex Skill 兼容性改进

## 许可证

MIT © [Chemit797](https://github.com/Chemit797)

---

🤖 面向 Claude Code 与 Codex 的可验证、可恢复文献下载工作流

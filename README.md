# Batch Papers Downloader

一个面向 Claude Code 和 Codex 的文献批量下载 Skill。输入 DOI、RIS、BibTeX 或 CSV 后，按以下顺序处理：

```text
公开来源 -> 用户授权的 Sci-Hub -> 可选机构访问 -> 人工处理
```

公开来源阶段查询 OpenAlex、Crossref，以及用户提供 API 联系邮箱时的 Unpaywall。每个下载结果都必须通过 PDF 文件头和大小检查。

## 安装

安装完整仓库，而不是只复制 `SKILL.md`，因为 Skill 会调用仓库内的脚本。

Claude Code：

```bash
git clone https://github.com/Chemit797/Batch_Papers-Downloader.git \
  ~/.claude/skills/literature-download
cd ~/.claude/skills/literature-download
npm install
```

Codex：

```bash
git clone https://github.com/Chemit797/Batch_Papers-Downloader.git \
  ~/.codex/skills/literature-download
cd ~/.codex/skills/literature-download
npm install
```

需要 Node.js 20 或更高版本。

## 使用

在支持 Skill 的 Agent 中说：

> 下载 `papers.ris` 中的论文，公开来源失败后可以使用 Sci-Hub。

也可以直接运行公开来源阶段：

```bash
node scripts/download_papers.js \
  --input papers.ris \
  --output ./papers \
  --stage oa
```

对公开来源失败的论文启用 Sci-Hub：

```bash
node scripts/download_papers.js \
  --output ./papers \
  --stage scihub \
  --allow-scihub
```

`--allow-scihub` 是必需的显式开关。可使用多个 `--scihub-mirror <url>` 覆盖默认镜像。

## 机构访问

Sci-Hub 失败后，Skill 会询问是否使用机构访问。用户应自己连接 VPN 并在浏览器完成登录；Skill 不应索取或保存账号、密码、Cookie 或令牌。

机构下载完成后，将 PDF 导入统一进度：

```bash
node scripts/download_papers.js \
  --output ./papers \
  --doi 10.xxxx/example \
  --import-file ./downloaded.pdf \
  --method vpn
```

## 输出

输出目录包含：

- `*.pdf`：验证通过的论文
- `progress.json`：断点续传状态
- `progress.csv`：便于查看的状态表
- `unresolved-dois.txt`：尚未下载的 DOI

状态包括 `pending`、`oa_unavailable`、`downloaded_oa`、`downloaded_scihub`、`awaiting_institution`、`downloaded_vpn` 和 `downloaded_manual`。

## 验证

```bash
npm test
npm run check
```

Sci-Hub 和机构访问的可用性会因地区、镜像、订阅和站点策略变化。使用者应自行确认适用的法律、机构政策和访问权限。

## License

MIT

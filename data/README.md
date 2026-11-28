# 工作区数据文件说明

平台把实验数据保存在浏览器工作区（localStorage），并提供可选的“文件夹同步”。这个目录用于放置导出的工作区文件，便于团队备份或随仓库归档。

## 平台会写出的文件

绑定数据文件夹后：

```text
你选择的文件夹/
├─ hall-workspace.json
└─ reports/
   ├─ calibration-report-2026-11-29-00-39.md
   ├─ angle-report-....md
   └─ ...
```

- `hall-workspace.json`：完整工作区快照，包含所有模块的输入、分析结果、批次与报告索引，以及报告正文。
- `reports/*.md`：生成报告时额外写出的 Markdown，图表以 data URI 内嵌，可独立打开/归档。

## 如何备份到本目录

1. 打开平台 → 页头“数据工作区” → **导出工作区 JSON**。
2. 把下载的 JSON 放入本目录，例如 `data/hall-workspace.json`。
3. 换电脑/浏览器时，在“数据工作区” → **导入工作区** 选择该文件，平台会恢复所有数据并刷新页面。

> 平台不会自动读取本目录中的文件；导入是显式操作，避免误覆盖当前实验。

## 浏览器内的存储键

| 键 | 内容 |
|---|---|
| `halllab.workspace.v1` | 主工作区：参数、数据行、分析结果、批次、报告元信息 |
| `halllab.report.v1.<module>` | 单模块报告正文（Markdown，含图表） |

报告与主工作区分开存储，日常输入不会因大报告反复序列化。

## 注意

- 清理浏览器站点数据、使用无痕模式或更换浏览器会丢失 localStorage。
- `File System Access API` 需要 Chrome / Edge 以及 HTTPS / localhost；页面必须在前台由用户点击授权。
- 本目录中的 JSON 可能包含实验数据与报告，公开仓库前请自行确认是否适合公开。

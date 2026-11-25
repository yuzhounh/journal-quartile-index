# Journal Quartile Index（JQI）

JQI 以 AJI Editions 的 Next.js 应用为底版，保留双语、浅色和深色主题、期刊搜索、学科浏览、统计、期刊详情、双语简介、相关期刊、历史曲线、登录、收藏列表、批量管理、CSV 导入导出和分享。登录和收藏沿用 AJI 的现有 Firebase 项目和 ISSN 标识格式。

## 本地运行

首次克隆后先生成年度数据。可以使用已有的 AJI Editions 数据快照，或按下面的示例下载同一基线：

```powershell
New-Item -ItemType Directory -Force tmp | Out-Null
Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/yuzhounh/aji-editions/e58c384ab5e83a951c0938c17cb12d3bcf461671/src/data/editions/editions.json.gz' -OutFile 'tmp/aji-editions.json.gz'
python build_data.py 'tmp/aji-editions.json.gz'
npm ci
npm run dev
```

开发服务器默认使用端口 9002。验证或运行生产构建分别使用 `npm run check`、`npm run build` 和 `npm start`。

## 数据来源和覆盖

- 六个版本依照 JCR 发布年度命名，覆盖 JCR 2021–2026。历史期刊行、影响因子和可用的 OA 等元数据来自 AJI Editions。中科院分区、新锐分区、Top 标记和权威期刊分级字段未导入。
- JCR 2026 的学科、分区和排名来自 [ShowJCR 固定数据快照](https://github.com/hitfyd/ShowJCR/tree/1e537a2717b81e6595b70c493d86adf2c4612934)。该版本的 OA 信息沿用最近可匹配的历史记录，无对应记录显示未知。
- JCR 2021–2025 的学科分区和排名主要来自 [lcpmgh/Journal 固定快照](https://github.com/lcpmgh/Journal/blob/532c877f8424ccefe8e8dfc4a2ccd363259febc4/journal_jcr_2025.csv)。该文件的 `Year` 是指标年度，2020–2024 分别对应 2021–2025 发布版。旧期刊主要按 ISSN/eISSN 匹配，原有 JIF 保留。新增的可识别期刊有可验证的学科分区及排名，OA 未知。
- JCR 2021–2023 的同名学科按 SCIE、SSCI 等索引分别保留。JCR 2024–2025 采用统一学科排名。JCR 2025 的源文件错置了 JIF 排名列，已与旧 ShowJCR 重叠条目核对；内部不一致的排名和分区留空。两份历史快照可能反映不同更新批次，查看历史评审依据时可通过 [Clarivate JCR](https://jcr.clarivate.com/) 确认。
- 分区比例以已知学科归属的记录数为分母，含分区缺失项。OA 比例以期刊数为分母。
- 构建年度数据时，按匹配的 ISSN/eISSN 为同一期刊生成统一显示名，并从保留的各年刊名生成搜索别名。已核实的出版社写法可在 `scripts/journal_names.py` 中按 ISSN 修订。来源刊名和各年的数据记录保存在原有字段中。
- 双语简介及相关期刊沿用 AJI Editions 压缩数据，通过原有按需读取逻辑加载。查看时无需调用模型。

重新生成年度数据时，在项目目录运行：

```powershell
python build_data.py "D:\Archives\20260815 AJI editions\src\data\editions\editions.json.gz"
```

生成的年度数据和年度网页数据包供本地使用，并由 Git 忽略。应用继承 [AJI Editions](https://github.com/yuzhounh/aji-editions) 的 [MIT 许可](LICENSE)。

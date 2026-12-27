# 黄河馆脉 · Yellow River Museum Atlas

> 黄河流域 45 家博物馆可视化分析平台（v1.1）
> 课程项目：《人工智能导论》期末考核 · 智能体编程

纯静态、离线可运行的可视化分析平台，面向文旅管理者与馆方决策者，回答一个平台级问题：

**黄河流域 45 家博物馆在空间上如何分布、与区域发展是否匹配、省际差距与协同机会在哪里？**

## 截图

![总览](screenshots/overview.png)
![M2 区域关联](screenshots/m2.png)
![M3 省际协同](screenshots/m3.png)
![M4 馆藏与服务](screenshots/m4.png)

## 功能

| 页面 | 内容 |
|---|---|
| `index.html` | 总览：4 个 KPI、三句话看懂、黄河 9 省区地图、省域馆数、参观量 Top 8、模块入口 |
| `m1.html` | M1 空间格局：6 类筛选、地图、省域/城市馆数、建馆年代、类型构成、省域×类型结构、城市参观量 Top 10、数据表 |
| `m2.html` | M2 区域关联：四象限散点、热度−经济错位条、GDP×馆数、旅游依赖度；点击城市打开详情抽屉 |
| `m3.html` | M3 省际协同：省际热力图、经济×密度、协同潜力 Top 10、人均参观排名、协同网络；权重滑块实时重算 |
| `m4.html` | M4 馆藏与服务：藏品总量、珍贵占比、类别覆盖矩阵、规模×占比散点、类别覆盖排行；2–3 家馆对比篮 |
| `museum.html?id=T0xx` | 博物馆详情：基本信息、运营、馆藏、城市经济、同城对标、口径备注 |
| `data.html` | 数据说明：覆盖率、口径限制、数据字典、来源表、全量数据表、CSV 下载 |

其他体验：

- 顶栏全局博物馆搜索
- “演示模式”：按 6 步引导（总览 → M1 → M2 西安 → M3 权重 → M4 对比 → 详情同城对标）
- 每个图表卡片可导出高清 PNG
- 浅色 / 深色模式、移动端单列布局、打印样式
- 筛选/权重/城市/对比状态写入 URL，复制链接即可复现当前视图
- 全部数字来自清洗后 CSV，缺失不补零，口径与来源逐条可追溯

## 本地运行

方式一：直接双击 `index.html`（已适配 `file://`，无需服务器、无需联网）。

方式二：

```bash
python -m http.server 8000
# 打开 http://localhost:8000/index.html
```

## 部署到 GitHub Pages

1. 在 GitHub 新建仓库，例如 `yellow-river-museum-atlas`；
2. 把本目录**里面的全部内容**上传到仓库根目录（确保 `index.html` 在根目录）；
3. 仓库 `Settings → Pages → Build and deployment`：
   - Source 选 `Deploy from a branch`
   - Branch 选 `main`，目录选 `/(root)`，保存；
4. 等待 1–2 分钟，访问：

```
https://<你的GitHub用户名>.github.io/yellow-river-museum-atlas/
```

仓库已包含 `.nojekyll`，避免 GitHub Pages 对静态资源做 Jekyll 处理。

## 目录结构

```
.
├─ index.html / m1.html / m2.html / m3.html / m4.html
├─ museum.html / data.html
├─ assets/
│  ├─ theme.css        主题、布局、浅/深色、响应式与打印样式
│  └─ app.js           数据加载、ECharts 配置、交互、搜索、演示模式、导出
├─ data/
│  ├─ museums.js       45 家博物馆（馆字段 + 城市/省份经济）
│  ├─ regions.js       43 行区域经济（9 省 + 34 市）
│  ├─ sources.js       S001–S008 来源表
│  ├─ meta.js          计数与合计
│  ├─ museums_joined.csv
│  └─ downloads/       数据说明页自包含下载
├─ vendor/
│  ├─ echarts.min.js   ECharts 5.5.1
│  └─ china-geo.js     中国省级边界 GeoJSON（DataV）
├─ screenshots/         README 用页面截图
├─ .nojekyll
└─ .gitignore
```

## 数据口径与限制

- 45 家为按黄河流域 9 省区配额选取的**样本**，不是全省博物馆全量；M3 密度/人均参观是“样本馆”口径。
- 年参观量 45/45；展览数 39/45（6 家未公开）；馆藏深采 13/45；城市旅游收入 42/45（太原/运城缺失）。
- 参观量年份混合：2024 年 38 家、2025 年 6 家、2023 年 1 家。
- 6 地人均可支配收入为城镇居民口径：兰州、天水、甘南、银川、固原、长治。
- 馆藏类别只有名称、无分项数量，M4 用“有无矩阵”，不伪造比例。
- 协同潜力是“空间邻近 + 类型互补 + 经济支撑”的可调权重代理指标，不作因果推断。
- 地图边界与坐标来自 OpenStreetMap / Photon（WGS84）；官方名录来自国家文物局《2021 年度全国博物馆名录》。

## 技术栈

HTML + CSS + 原生 JavaScript + ECharts 5.5.1；无构建、无后端、无 CDN、无 API 密钥。数据以本地 JS 全局变量加载，适配 `file://` 与 GitHub Pages。

## 署名与声明

地图边界 © OpenStreetMap contributors（ODbL）。数据来源：国家文物局全国博物馆年度报告信息系统、2021 年度全国博物馆名录、各馆官网与省市统计公报。本项目为课程作业，数据仅用于教学分析，不构成官方统计口径。

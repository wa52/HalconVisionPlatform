# 实机审查记录

所有证据来自本分支正在运行的 React 页面，页面视口内无其他窗口。T3 浏览器设备像素比为 1.5，1440 × 900 视口保存为 2160 × 1350 PNG。工件是合成样本，框、节点、曲线与表格由原型实时绘制。分数为工程自评，满分 5 分。每行顺序为协调、层次、排版、组件、空间、交互、完成度。最终验收留给产品使用者。

## 搭建期间的预审

这次预审未计入完整原型的三轮审查。初始画布跟随浏览器深色偏好，异步量尺寸过早，部分节点在视口外。强制浅色画布，按节点和端口的实际包围盒取景，监听面板尺寸。图像从铺满改为全图适配，给贴边控制点留出余量。

| 预审 | 协调 | 层次 | 排版 | 组件 | 空间 | 交互 | 完成度 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 开始 | 2 | 3 | 3 | 3 | 2 | 2 | 2 |
| 复看 | 4 | 4 | 4 | 4 | 4 | 4 | 3 |

当时监控、验证和归档尚未接通。后续完善全套视图后才启动第一轮。证据文件名中的 r1 是预审的原始命名。[画布前](../../docs/screenshots/design-review/r1-before-graph.png) · [画布后](../../docs/screenshots/design-review/r1-after-graph.png) · [图像前](../../docs/screenshots/design-review/r1-before-image.png) · [图像后](../../docs/screenshots/design-review/r1-after-image.png)

## 第一轮 · 工作空间与布线

完整初版 8417587。逐页检查[编排](../../docs/screenshots/design-review/initial-graph.png)、[调试](../../docs/screenshots/design-review/initial-image.png)、[任务](../../docs/screenshots/design-review/initial-tasks.png)、[监控](../../docs/screenshots/design-review/initial-monitor.png)、[测量](../../docs/screenshots/design-review/initial-study.png)、[归档](../../docs/screenshots/design-review/initial-archive.png)、[相机](../../docs/screenshots/design-review/initial-camera.png)、[显示](../../docs/screenshots/design-review/initial-display.png)和[模型](../../docs/screenshots/design-review/initial-models.png)。

| 第一轮 | 协调 | 层次 | 排版 | 组件 | 空间 | 交互 | 完成度 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 修改前 | 4 | 4 | 3 | 3 | 3 | 3 | 3 |
| 编排复看 | 4 | 4 | 4 | 4 | 4 | 4 | 4 |

- [原来的定位支路](../../docs/screenshots/design-review/initial-alignment.png)中两路输入交叉。19 px 命中区令线头脱离可见插座。按位姿与原图的上下游关系重排入口，连接端点按圆心绘制，使用方向标记与过路避让。保留当前接线端口并亮起兼容目标。[复看定位分支](../../docs/screenshots/design-review/round-1-alignment.png)。
- 点击连线时原先检查器没有上下文。新增[连接属性](../../docs/screenshots/design-review/round-1-connection.png)，显示两端、约束与本轮传输值。端口页支持键盘选择兼容输出。选择校验和双击结果会展开相应面板。
- [缩小窗口后](../../docs/screenshots/design-review/round-1-small-before.png)，三栏挤压到 49%，默认面板沿用大窗口尺寸。引入随窗口变化的默认尺寸、折叠阈值及分级缩放。手动调整后保留个人布局。1024 × 640 的同一画布[复看时为 71%](../../docs/screenshots/design-review/round-1-small-after.png)，小比例下优先名称、端口和摘要，耗时转由下方结果表承担。[常用尺寸复看](../../docs/screenshots/design-review/round-1-graph.png)。
- 初版的多 ROI 重复标识、监控实测与期望不分、验证双空态和模型页大片空白留到第二、第三轮逐一处理。
- 断网单文件 Chromium 交互回归通过 5 组。初次测试里水平 SVG 的包围盒高度为零，改用真实路径中点单击。运行结果的动态计数原先进入了按钮名称，改成稳定的可访问名称。

## 第二轮 · 图像、示教与判定

| 第二轮 | 协调 | 层次 | 排版 | 组件 | 空间 | 交互 | 完成度 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 修改前 | 4 | 3 | 3 | 3 | 3 | 3 | 3 |
| 调试与运行复看 | 4 | 5 | 4 | 4 | 4 | 4 | 4 |

- [初次展示六区](../../docs/screenshots/design-review/round-2-before-rois.png)时，多层标签重复，找不到单个 ROI 与结果的对应关系。相同标签合并，标尺跟随缩放与平移，增加[聚焦及编辑手柄](../../docs/screenshots/design-review/round-2-focus.png)。[区域明细](../../docs/screenshots/design-review/round-2-roi-table.png)逐行对应选区、类别、置信度、耗时与掩膜序号，缺件时保留原始索引。图层按同一来源、帧、空间及尺寸筛选。[独立放大](../../docs/screenshots/design-review/round-2-detached.png)保留所选输出与图层。
- [任务编辑](../../docs/screenshots/design-review/round-2-tasks.png)把已被占用的分支收起，保留归属原因。绑定区域可从图像属性反向重绘。模板只使用当前上游单帧，文件夹需明确选取或先运行。清除模板使已有基准失效，歧义时清空位姿并跳过下游。
- [正常运行](../../docs/screenshots/design-review/round-2-monitor.png)合并冗余面板标题，展示逐任务实测与期望。对照[缺件](../../docs/screenshots/design-review/round-2-ng.png)，流程成功、产品 NG 和失败位置同时可见。[取像异常初版](../../docs/screenshots/design-review/round-2-error-before.png)保留大块空白，悬浮消息遮住日志。[改进后](../../docs/screenshots/design-review/round-2-error-after.png)清空旧图，指明中断节点和跳过链，错误消息进入下方状态栏。
- 离线单文件 Chromium 共 17 组交互通过，覆盖图表编辑、共享 ROI、示教、任务、采集、显示、模型、快捷键、取消与归档失败。输入中按 F5 或 Ctrl+S 会先提交当前值。F7 在放大对话框内仍可停止。特意令上次取像和本次归档分别失败，发现两个报错区域均存在，测试已按当前归档区精确定位。

## 第三轮 · 测量来源与历史复核

| 第三轮 | 协调 | 层次 | 排版 | 组件 | 空间 | 交互 | 完成度 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 修改前 | 3 | 3 | 4 | 4 | 2 | 3 | 3 |
| 验证、归档、模型复看 | 4 | 5 | 4 | 4 | 5 | 4 | 4 |

- [首次采样前](../../docs/screenshots/design-review/round-3-before-study.png)统计栏、曲线和记录表同时为空。改成[测量来源](../../docs/screenshots/design-review/round-3-measurement.png)，先核对帧、测量标记和换算关系，允许直接定位相关节点。首次记录后切入统计。实机按顺序采样 12 次，第 6 次模拟取像失败。[图上断开连线](../../docs/screenshots/design-review/round-3-samples.png)，表格保留失测，统计 11 个有效值。切换流程保留未提交的样本编号和已有记录。统一按本机时间展示，导出保留 UTC。
- [旧模型列表](../../docs/screenshots/design-review/round-3-before-bindings.png)只有四行，详情再次重复名称。增加[绑定检查](../../docs/screenshots/design-review/round-3-bindings.png)，以图像、区域、逐字段值和运行来源辅助确认。只展示配置一致的结果，未运行时显示输出类型与源图预览。
- [原归档](../../docs/screenshots/design-review/round-3-before-archive.png)内示例记录时刻在刷新后重生成，排序不连续。示例记录现在按项目独立保存，[复看时序](../../docs/screenshots/design-review/round-3-times.png)。载入演示项目会建立新副本。补上轮次和独立执行状态，可按当前目录或本页检索。[实测与期望分列](../../docs/screenshots/design-review/round-3-archive.png)并带单位。[只读连接图](../../docs/screenshots/design-review/round-3-snapshot.png)可选中节点，显示端口、当时配置以及优先生效的共享区域，避免误读节点自身的空 ROI。
- 新增 6 组离线 Chromium 测试，逐轮执行并独立复算导出统计量、比较同字节与异字节图像摘要、检查项目归档开关和历史时序、坏条目隔离、目录检索、只读快照切换与未运行模型。6 组通过。

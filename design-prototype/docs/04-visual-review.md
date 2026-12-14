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

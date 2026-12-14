# 现场工作路径与原型范围

基线为 wa52/HalconVisionPlatform 的 bcd711eb06587ad591f7ffc9dff519bfefb63f97。已核对 README、AGENTS、ARCHITECTURE、NODE_STATUS、PLAN、专项节点文档、控件事件、ViewModel、五个项目和现有验证入口。另只读对照本机未提交的 HalconNodeCatalog、WorkflowRunCoordinator 与工作区拆分。正式仓库的 README 和 NODE_STATUS 分段累计更新，19 项之后还增加了自动和动态阈值。以提供器和工作区注册为准。工具只构造声明提供器，导出 24 个节点、115 个参数和 141 个端口，含三个测试节点。

## 使用者与关键决策

工程师反复在连接、示教、检查上一帧、改阈值和运行之间切换。操作员更关心这一个工件是否完成检测、哪条规则失败、能否继续取像。复核者需要独立的逐轮记录、配置和资源证据。保留同一份流程和选择，不让切页完成一次隐含运行。

- 编排从项目、流程到图，选择节点后能看到预览、参数、端口及耗时。选择结果行把焦点带回节点。文件操作和流程操作分开，运行只有一组。
- 调试从运行顺序到图像，按帧、来源、空间、端口区分原图、处理图、基准图和掩膜。在图外选绘制动作，图内只保留几何、控制点和结果。独立放大不挪用画布缩放。
- 任务从命名区域到独占分支、末端规则、必检与可选，再看逐条原因。共享区域覆盖成员的局部范围，不破坏节点自带配置。
- 监控只看当前轮次、判定、选定的内容和异常。检测显示配置另页维护底图、分层、字段和面板。历史数据明确只读。
- 验证按长度字段和标准件锁定配置，逐次采样，缺测不当作零。归档按项目和目录分页读取，执行加载身份与归档时观察分列。
- 配置容纳相机模拟器、模型绑定和检测显示。浏览器不能借用正式相机、模型、原生对象或授权。所有演示推理输出和时序均须明示。

## 从源代码到界面

| 层 | 读取重点 | 设计约束 |
|---|---|---|
| Domain | ProjectDocument、FlowDocument、NodeInstance、端口方向、FrameReference、规则、几何与检测 DTO | 文档、瞬态选中、单轮值分开。标注图和原始图不可混用 |
| Application | WorkflowGraphValidator、WorkflowExecutionEngine、InspectionPlan、ProductInspectionEvaluator、MeasurementStudy、MatchCandidateEvaluator | 拓扑与类型校验、失败传播、配置失效、拒绝不可信位姿、限定测量来源 |
| Halcon | 各 NodeProvider 和 Executor、DlRoiSet、模型缓存、相机管理、坐标矫正 | 描述参数的含义和交互，原型不给任何模拟值赋予精度承诺 |
| Persistence | ProjectStore、WorkflowRunArchiveStore、WorkflowArchiveHistory、ArchiveResourceFingerprint | 复制重映射、只读快照、文件身份用途分离，原型使用独立存储 |
| App | MainWindow 各分部、FlowTab、Workspace、NodeParameter、DetectionDashboard/Tile/Content、InspectionReview、任务/验证/归档/放大窗口 | 统一状态并替换非必要的多窗口往返，模式切换保留当前对象 |

## 设计取舍

参考 [MERLIC 的选中工具工作区](https://www.mvtec.com/doc/merlic/26.10/manual/en-us/Content/Creator/User_interface_creator/tool_workspace.html)，让基本参数与扩展输出分层。[MERLIC 连线语义](https://www.mvtec.com/doc/merlic/26.03/manual/en-us/Content/Creator/Building_mvapps/working_with_connections.html)启发了端口兼容提示。参考 [Grasshopper 组件](https://developer.rhino3d.com/en/guides/grasshopper/csharp-essentials/1-grasshopper-csharp-component/)把输入和输出固定到相对的两侧。[Cognex 的冻结回看](https://support.cognex.com/fr/help-articles/web-hmi-filmstrip)提示我们将历史检查和当前轮状态分离。未复刻参考软件的图形和布局。

初步方案曾考虑把节点、图像、表格平铺成三列等宽视图。实际端口最多的快捷匹配有 16 个输出，三等分会迫使连线和图像同时缩小。采用按任务切换焦点的布局，编排保留所选节点的即时图像，调试则把中心交给像素，并共用右侧参数检查器。识别点是工件图上真实可选的区域与画布、任务、判定逐项对应。画布只展开当前需要的端口，其他端口保留明确的展开入口。

```text
应用  项目与保存      流程上下文           演示情景    单次 / 连续 / 停止
导航 │ 节点库或步骤 │  画布 / 图像       │ 当前节点、端口与参数
     │              │  选择联动的结果、日志、性能  │
                   当前模式、帧、状态及问题反馈
```

以白色 #FFFFFF、网格灰 #F5F7FA、字色 #182737、仪表青 #007D78、信号绿 #10805A、异常红 #BB3945 为起点。原图保持真实背景。沿用现有镜头标志。西文采用 IBM Plex Sans，简中为微软雅黑 UI，测量数据用 IBM Plex Mono。细分隔线与四像素间距体系，点击区域和可见图形分开。按实际渲染调整。

# 灰度化与均值滤波（2026-11-28）

入口：节点库 → 图像处理。建议连接：读取图像 → 灰度化 → 均值滤波 → 二值化 → Blob 分析。两个节点也可单独使用。

## 行为与参数

灰度化：HALCON Rgb1ToGray 转换 RGB，单通道复制输出，无需配置。保留尺寸、坐标及裁减图像域，不修改上游共享图像。

均值滤波：HALCON MeanImage，横向和纵向核尺寸常显，范围为 1–99 的奇数整数，默认 3×3；1×1 保持像素值。单通道/RGB 均可，保留通道、尺寸及像素类型。首版只接受完整图像域，需放在位置矫正之前，避免裁减域无效边缘进入计算；不会自行扩充有效域。

共同支持 byte、uint2、int2、real；一次一张图，文件夹通过工作台连续运行。使用原有 image 端口，输出尺寸、数量、通道及像素类型；执行引擎保留帧来源、坐标空间和已有标注身份。未知双通道等图像语义明确拒绝。

均值会平滑边缘，可能改变阈值、定位和测量结果，需要真实样本调参；不宣称自动提高准确率。中值和高斯等其他滤波未实现。

## 真实界面与验收

沿用原有属性、矢量图标、1500ms 中文提示、预览与错误传播，没有新增窗口或重复入口。核尺寸直接可改，灰度化没有多余配置。

- [正常运行](screenshots/grayscale-mean-filter-20261128.jpg)：实际五节点链路和滤波预览。
- [非法参数](screenshots/mean-filter-error-20261128.jpg)：偶数核使节点失败、下游跳过，旧图清除。

截图使用合成图像执行真实 HALCON，不是产线精度证据。真实窗口完成打开、运行、参数修改、错误提示及修正恢复、保存和正常关闭。

59 项专项通过，覆盖灰度亮度、均值像素值、RGB 通道、1×1 核、非法参数、裁减域、未知通道、多帧、取消、像素类型、重复资源释放、五节点链路、帧/空间保持、失败传播和保存恢复。37 项节点添加与166 项布局检查通过。原始记录：[专项](evidence/preprocessing-20261128/algorithm.json)、[添加](evidence/preprocessing-20261128/node-add.txt)。未覆盖用户原始图片、模型或项目。

Release 构建/发布无编译错误；NuGet 漏洞源不可访问产生 NU1900，在线依赖安全检查未完成。未做真实样本精度、长期节拍和独立审核。

视觉审查七维（协调、层次、排版、组件、空间、交互、完成度）各 4/5：参数完整可见、名称对齐、无新增遮挡，节点列表增长后可滚动。常用尺寸完成正常/错误/恢复状态交互；最小/常用边界由布局工具覆盖，未逐一人工验证不同显示器与 DPI。

复跑使用新输出目录：

```powershell
dotnet build tools/HalconPreprocessingTrial/HalconPreprocessingTrial.csproj -c Release -m:1
dotnet tools/HalconPreprocessingTrial/bin/Release/net8.0-windows/HalconPreprocessingTrial.dll artifacts/preprocessing-new
```

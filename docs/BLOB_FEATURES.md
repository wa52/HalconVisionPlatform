# Blob特征、筛选与排序（2026-11-28）

仍使用原来的“Blob 分析”节点，没有增加重复节点。旧项目仅有minimumArea/maximumArea时，新增参数使用中性默认值：不额外筛选、不截取、保留原始顺序。

## 操作

常用区保留面积范围，增加排序下拉框：原始、面积降序、按重心从上到下、按重心从左到右。高级筛选默认折叠，提供圆度上下界、包围框宽高比上下界、最多保留数量（0为全部）。流程为任务区域限制→连通→面积筛选→圆度/宽高比AND筛选→排序→截取。边界值包含等号，排序相同值保持稳定顺序。

宽高比是轴对齐包围框的宽÷高，宽/高包含两端像素，不是旋转矩形长短边比。重心是区域像素重心，不是拟合圆心或示教几何中心。HALCON Circularity不应替换理解成通用周长公式；小方块也可能获得很高圆度，应与面积等条件共同使用，并用真实样本选阈值。

## 输出契约

- 原有regions、count继续表示最终保留区域与数量。
- 新增objects数组：Index（最终1起始序号）、SourceIndex（面积筛选后候选序号）、Area、Row/Column、Bounds、Width/Height、Circularity、AspectRatio。
- regions第Index个对象与对应objects记录逐一对应；SourceIndex不是跨帧产品跟踪ID。
- 无结果时count=0、objects=[]、regions为空对象元组，不用假零坐标代表目标。
- 输入区域不修改；托管特征无原生句柄。HALCON特征批量计算，排序后选取区域对象。

节点输出页沿用现有数组字段展开（最多200项）及完整数据复制。当前没有新增每目标独立公差编辑器、旋转方向、轮廓导出或跨帧跟踪。仍需使用统一检测任务判定，不能把“执行成功”当作产品OK。

项目字段保持兼容，旧项目可在新程序运行；**使用新增筛选参数的方案不得交给旧程序运行**，旧版本可能忽略这些参数。部署应锁定已验收版本，不将普通保存理解为向旧版本安全降级。

## 验证与限制

63项专项通过，覆盖真实HALCON区域的面积/重心/包围框、区域与特征排序对应、等值边界、组合筛选、数量限制、任务区域、空结果、非法参数、取消、30次资源释放、实际读图链路及保存恢复。原有预处理59项、形态学65项、添加节点37项、布局166项通过。

专项最初假定GenCircle栅格化后的重心等于示教坐标，检查失败。实测像素重心相差半像素，并观察到5×5小方块圆度约0.995；修正检查数据的几何假设，未修改HALCON特征值或放宽产品判定。记录见[实际特征](evidence/blob-features-20261128/features.json)。

1000轮5MP合成BMP单目标链路P50=10.232ms、P95=14.119ms、P99=15.777ms，与此前10.237/14.265/15.855ms接近，未见明显回退；不是统计显著性结论。大量连通域会增加特征计算、数组与归档负载，尚未做高密度极限和长期验收。计时不含WPF/相机/归档/PLC，沿用[原测量边界](PERFORMANCE_OPTIMIZATION.md)。

真实WPF窗口完成载入、运行、排序修改重跑、高级展开/滚动、逐目标字段、保存关闭。常用参数和低频参数分开，没有重复入口，提示沿用1500ms；视觉七维各4/5，控件没有新增遮挡，长参数可通过面板滚动到达。最小/常用布局由自动检查覆盖，未逐一人工检查不同DPI。截图为合成样本实际运行，不是产线精度证明：[面积排序](screenshots/blob-features-20261128.jpg)、[按列排序后重跑](screenshots/blob-sort-column-20261128.jpg)。

Release发布无编译错误；NU1900表示NuGet在线漏洞检查不可访问。真实产品精度、密集目标性能、独立审核未完成。没有修改用户原图、模型或项目，检查写入独立artifacts目录。

原始证据：[专项](evidence/blob-features-20261128/algorithm.json)、[性能](evidence/blob-features-20261128/performance.json)、[添加节点](evidence/blob-features-20261128/node-add.txt)。

```powershell
dotnet build tools/HalconBlobFeatureTrial/HalconBlobFeatureTrial.csproj -c Release -m:1
dotnet tools/HalconBlobFeatureTrial/bin/Release/net8.0-windows/HalconBlobFeatureTrial.dll artifacts/blob-new
```

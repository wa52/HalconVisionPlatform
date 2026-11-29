using System.IO;
using System.Text.Json;
using HalconDotNet;
using HalconVision.Application;
using HalconVision.Domain;
using HalconVision.Halcon;
using HalconVision.Persistence;

if(args.Length!=1||Directory.Exists(args[0]))return 2;
var root=Path.GetFullPath(args[0]);Directory.CreateDirectory(root);
var checks=new List<string>();
void Check(bool value,string label){if(!value)throw new Exception(label);checks.Add(label);}
JsonElement J<T>(T value)=>JsonSerializer.SerializeToElement(value);
var node=new NodeInstance{TypeId=HalconNodeProvider.BlobAnalysis,DisplayName="Blob 特征",X=650,Y=120,Parameters=new(){{"minimumArea",J(1d)},{"maximumArea",J(100000d)}}};
NodeInstance Config(params (string key,object value)[] settings){var copy=node with{Parameters=new(node.Parameters)};foreach(var s in settings)copy.Parameters[s.key]=J(s.value);return copy;}
NodeExecutionContext Context(HRegion region,NodeInstance? config=null)=>new(config??node,new Dictionary<string,JsonElement>{{"region",J(new{width=160,height=128,count=1})}},default,_=>{},new Dictionary<string,object?>{{"region",region}});
NodeExecutionOutput Execute(HRegion region,NodeInstance? config=null)=>new HalconBlobAnalysisExecutor().ExecuteAsync(Context(region,config)).GetAwaiter().GetResult();
BlobFeature[] Features(NodeExecutionOutput output)=>output.Ports["objects"].Deserialize<BlobFeature[]>()!;
void Release(NodeExecutionOutput output){var region=(HRegion)output.RuntimePorts!["regions"]!;region.Dispose();Check(!region.IsInitialized(),"输出区域释放");}
try
{
    using var a=new HRegion(10d,20d,19d,39d);using var b=new HRegion(45d,100d,49d,104d);using var circle=new HRegion();circle.GenCircle(85d,50d,10d);
    using var ab=a.Union2(b);using var source=ab.Union2(circle);var original=source.AreaCenter(out double _,out double _);
    circle.AreaCenter(out double circleRow,out double _);
    var legacy=Execute(source);var oldFeatures=Features(legacy);
    Check(legacy.Ports["count"].GetInt32()==3&&oldFeatures.Length==3,"旧项目只有面积参数时仍保留全部目标");
    var rectangle=oldFeatures.Single(f=>f.Area==200);
    Check(rectangle.Row==14.5&&rectangle.Column==29.5,"矩形重心坐标准确");
    Check(rectangle.Width==20&&rectangle.Height==10&&rectangle.AspectRatio==2,"包围框像素尺寸包含两端且宽高比准确");
    Check(rectangle.Bounds.RowBegin==10&&rectangle.Bounds.ColumnEnd==39,"包围框使用原图行列坐标");Release(legacy);
    var ordered=Execute(source,Config(("sortBy","area-desc")));var sorted=Features(ordered);
    Check(sorted.Select(f=>f.Area).SequenceEqual(sorted.Select(f=>f.Area).OrderDescending()),"按面积降序排序");
    var regions=(HRegion)ordered.RuntimePorts!["regions"]!;
    foreach(var feature in sorted){using var item=regions.SelectObj(feature.Index);var area=item.AreaCenter(out double row,out double col);Check(area==feature.Area&&row==feature.Row&&col==feature.Column,"排序后区域与特征序号严格对应");}Release(ordered);
    var limited=Execute(source,Config(("sortBy","area-desc"),("maximumObjects",2)));Check(Features(limited).Length==2&&Features(limited).Last().Area==200,"先排序后截取目标数量");Release(limited);
    var ratio=Execute(source,Config(("minimumAspectRatio",2d),("maximumAspectRatio",2d)));Check(Features(ratio).Single().Area==200,"宽高比边界包含等值");Release(ratio);
    var circular=Execute(source,Config(("minimumCircularity",.85),("minimumArea",100d)));File.WriteAllText(Path.Combine(root,"features.json"),JsonSerializer.Serialize(new{all=oldFeatures,selected=Features(circular)},new JsonSerializerOptions{WriteIndented=true}));Check(Features(circular).Length==1&&Math.Abs(Features(circular)[0].Row-circleRow)<1e-9,"面积与圆度组合筛选圆形目标");Release(circular);
    var none=Execute(source,Config(("minimumCircularity",.85),("minimumAspectRatio",2d)));Check(none.Ports["count"].GetInt32()==0&&Features(none).Length==0&&((HRegion)none.RuntimePorts!["regions"]!).CountObj()==0,"组合筛选采用AND且无结果为空对象元组");Release(none);
    var column=Execute(source,Config(("sortBy","column")));Check(Features(column).Select(f=>f.Column).SequenceEqual(Features(column).Select(f=>f.Column).Order()),"按重心从左到右排序");Release(column);
    var scoped=Execute(source,Config(("roi","70,30,105,70")));Check(Math.Abs(Features(scoped).Single().Row-circleRow)<1e-9,"任务区域裁剪后特征仍为原图坐标");Release(scoped);
    using var empty=new HRegion();empty.GenEmptyRegion();var zero=Execute(empty);Check(zero.Ports["count"].GetInt32()==0&&Features(zero).Length==0,"空区域无假目标");Release(zero);
    foreach(var settings in new[]{new[]{("minimumCircularity",(object)2d)},new[]{("minimumAspectRatio",(object)3d),("maximumAspectRatio",(object)2d)},new[]{("maximumObjects",(object)1.5)},new[]{("sortBy",(object)"unknown")}})
    {try{var output=Execute(source,Config(settings));Release(output);throw new Exception("非法参数未拒绝");}catch(InvalidDataException){Check(true,"非法范围数量排序明确拒绝");}}
    try{var output=new HalconBlobAnalysisExecutor().ExecuteAsync(Context(source) with{CancellationToken=new CancellationToken(true)}).GetAwaiter().GetResult();Release(output);throw new Exception("取消失败");}catch(OperationCanceledException){Check(true,"响应取消请求");}
    for(var i=0;i<30;i++)Release(Execute(source));Check(source.AreaCenter(out double _,out double _)==original,"重复处理不修改输入区域");

    using var black=new HImage();black.GenImageConst("byte",160,128);using var painted=source.PaintRegion(black,255d,"fill");var imagePath=Path.Combine(root,"input.png");painted.WriteImage("png",0,imagePath);
    var reader=new NodeInstance{TypeId=HalconNodeProvider.ImageRead,DisplayName="读取图像",X=30,Y=120,Parameters=new(){{"path",J(imagePath)}}};
    var threshold=new NodeInstance{TypeId=HalconNodeProvider.Threshold,DisplayName="二值化",X=340,Y=120,Parameters=new(){{"minimum",J(128d)},{"maximum",J(255d)}}};
    var sortedNode=Config(("sortBy","area-desc"),("maximumObjects",2));
    var flow=new FlowDocument{Name="Blob 特征验证",Nodes=[reader,threshold,sortedNode],Edges=[new(Guid.NewGuid(),reader.Id,"image",threshold.Id,"image"),new(Guid.NewGuid(),threshold.Id,"region",node.Id,"region")]};
    var registry=new NodeRegistry();registry.Register(new Inputs(),[new HalconImageReadExecutor(),new HalconThresholdExecutor(),new HalconBlobAnalysisExecutor()]);
    var engine=new WorkflowExecutionEngine(registry,new WorkflowGraphValidator(registry));
    using(var run=engine.RunAsync(flow).GetAwaiter().GetResult())
    {
        Check(run.Status==WorkflowRunStatus.Success&&run.NodeResults.Last().Outputs["objects"].GetArrayLength()==2,"实际读图二值化Blob特征链通过");
        var objects=run.RuntimeOutputs!.Values.SelectMany(v=>v.Values).OfType<HObject>().ToArray();run.Dispose();Check(objects.All(o=>!o.IsInitialized()),"流程原生资源整体释放");
    }
    registry.Register(new AdaptiveThresholdNodes(),
        [new HalconThresholdExecutor(AdaptiveThresholdNodes.Automatic), new HalconThresholdExecutor(AdaptiveThresholdNodes.Dynamic)]);
    foreach (var type in new[] { AdaptiveThresholdNodes.Automatic, AdaptiveThresholdNodes.Dynamic })
    {
        var parameters = new Dictionary<string, JsonElement> { ["bright"] = J(true),
            ["windowSize"] = J(31), ["offset"] = J(10), ["roi"] = J("8,15,22,42") };
        var thresholdFlow = flow with { Nodes = [reader, threshold with { TypeId = type, Parameters = parameters }, node] };
        using var test = await engine.RunAsync(thresholdFlow);
        Check(test.Status == WorkflowRunStatus.Success, type + " 接入 Blob：" + string.Join("；", test.Errors));
        var detected = test.NodeResults.Last().Outputs["objects"].Deserialize<BlobFeature[]>()!;
        Check(detected.Length == 1 && detected[0].Bounds.RowBegin == 10 && detected[0].Bounds.ColumnEnd == 39,
            type + " 仅分割 ROI 内的目标且保持原坐标");
        if (type == AdaptiveThresholdNodes.Automatic)
            Check(test.NodeResults.Single(r => r.NodeId == threshold.Id).Outputs["region"].GetProperty("usedThreshold").TryGetInt32(out _),
                "自动阈值记录实际灰度分界");
        else
        {
            parameters["windowSize"] = J(4);
            using var invalid = await engine.RunAsync(thresholdFlow);
            Check(invalid.Status == WorkflowRunStatus.Failed && invalid.NodeResults.Last().Status == NodeExecutionStatus.Skipped,
                "非法动态窗口阻断下游 Blob");
        }
    }
    var store=new ProjectStore();var workspace=store.CreateProject(Path.Combine(root,"Blob特征.hvproj"),"Blob 特征验证");store.SaveProject(workspace,[flow]);Check(store.OpenProject(workspace.ProjectFilePath).Project.Flows.Single().Nodes.Last().Parameters["sortBy"].GetString()=="area-desc","排序筛选参数接线保存恢复");
    File.WriteAllText(Path.Combine(root,"summary.json"),JsonSerializer.Serialize(new{count=checks.Count,checks},new JsonSerializerOptions{WriteIndented=true}));Console.WriteLine($"PASS {checks.Count} 项Blob特征检查");return 0;
}
catch(Exception error){File.WriteAllText(Path.Combine(root,"error.txt"),error.ToString());Console.Error.WriteLine(error);return 1;}
sealed class Inputs:INodeDefinitionProvider
{public IEnumerable<NodeDefinition> GetDefinitions()=>new HalconNodeProvider().GetDefinitions().Where(n=>n.TypeId is HalconNodeProvider.ImageRead or HalconNodeProvider.Threshold or HalconNodeProvider.BlobAnalysis);}

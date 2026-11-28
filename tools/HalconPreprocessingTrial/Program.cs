using System.IO;
using System.Text.Json;
using HalconDotNet;
using HalconVision.Application;
using HalconVision.Domain;
using HalconVision.Halcon;
using HalconVision.Persistence;

if(args.Length!=1 || Directory.Exists(args[0]))return 2;
var root=Path.GetFullPath(args[0]);Directory.CreateDirectory(root);
var checks=new List<string>();
void Check(bool ok,string label){if(!ok)throw new Exception(label);checks.Add(label);}
JsonElement J<T>(T value)=>JsonSerializer.SerializeToElement(value);
NodeInstance Node(string id,double x)=>new(){TypeId=id,DisplayName=new HalconPreprocessingNodeProvider().GetDefinitions().Single(n=>n.TypeId==id).DisplayName,X=x,Y=110,
    Parameters=new HalconPreprocessingNodeProvider().GetDefinitions().Single(n=>n.TypeId==id).Parameters.ToDictionary(p=>p.Id,p=>p.DefaultValue!.Value)};
var gray=Node(HalconPreprocessingNodeProvider.Grayscale,270);var mean=Node(HalconPreprocessingNodeProvider.MeanFilter,520);
NodeExecutionContext Context(HImage image,NodeInstance node)=>new(node,new Dictionary<string,JsonElement>(),default,_=>{},new Dictionary<string,object?>{{"image",image}});
HImage Execute(INodeExecutor executor,NodeExecutionContext context)=>(HImage)executor.ExecuteAsync(context).GetAwaiter().GetResult().RuntimePorts!["image"]!;
double Pixel(HImage image,double row,double col){using var value=image.GetGrayval(row,col);return value.D;}
void Reject(INodeExecutor executor,NodeExecutionContext context,string label)
{try{using var output=Execute(executor,context);throw new Exception("未拒绝："+label);}catch(InvalidDataException){Check(true,label);}}
try
{
    var grayExecutor=new HalconGrayscaleExecutor();var meanExecutor=new HalconMeanFilterExecutor();
    using var black=new HImage();black.GenImageConst("byte",128,96);
    using var whole=new HRegion(0d,0d,95d,127d);using var red=whole.PaintRegion(black,255d,"fill");
    using var rgb=red.Compose3(black,black);
    using(var output=Execute(grayExecutor,Context(rgb,gray)))
    {
        using var channels=output.CountChannels();Check(channels.I==1,"RGB 灰度化为单通道");
        Check(Math.Abs(Pixel(output,20,20)-76)<=1,"红色转换为正确亮度");
        using var before=rgb.GetGrayval(20d,20d);Check(before.ToDArr().SequenceEqual(new[]{255d,0d,0d}),"RGB 输入保持不变");
    }
    using(var copy=Execute(grayExecutor,Context(red,gray)))Check(Pixel(copy,20,20)==255,"单通道输入复制且数值不变");
    using var spot=new HRegion(40d,40d,40d,40d);using var impulse=spot.PaintRegion(black,255d,"fill");
    using(var filtered=Execute(meanExecutor,Context(impulse,mean)))
    {
        Check(Math.Abs(Pixel(filtered,40,40)-255d/9)<1,"3×3 均值滤波中心数值正确");
        Check(Pixel(filtered,10,10)==0 && Pixel(impulse,40,40)==255,"均值不污染远处像素和输入");
        filtered.GetImageSize(out int w,out int h);Check(w==128&&h==96,"滤波保留图像尺寸");
    }
    using(var filtered=Execute(meanExecutor,Context(rgb,mean)))
    {using var channels=filtered.CountChannels();Check(channels.I==3,"均值滤波保留 RGB 通道数");}
    var identity=mean with{Parameters=new(){{"maskWidth",J(1)},{"maskHeight",J(1)}}};
    using(var filtered=Execute(meanExecutor,Context(impulse,identity)))Check(Pixel(filtered,40,40)==255,"1×1 核保持像素");
    foreach(var value in new object[]{0,2,101,3.5,"3"})
        Reject(meanExecutor,Context(black,mean with{Parameters=new(){{"maskWidth",J(value)}}}),"非法滤波核拒绝："+value);
    using var roi=new HRegion(10d,10d,70d,70d);using var reduced=rgb.ReduceDomain(roi);
    using(var output=Execute(grayExecutor,Context(reduced,gray)))
    {using var domain=output.GetDomain();Check(domain.AreaCenter(out double _,out double _)==3721,"灰度化保留裁减图像域");}
    Reject(meanExecutor,Context(reduced,mean),"滤波拒绝含无效边缘的裁减域");
    using var two=black.AppendChannel(black);Reject(grayExecutor,Context(two,gray),"灰度化拒绝未知双通道语义");
    using var tuple=rgb.ConcatObj(rgb);Reject(grayExecutor,Context(tuple,gray),"拒绝混合多帧预处理");
    Reject(grayExecutor,Context(black,gray) with{RuntimeInputs=null},"缺失图像输入拒绝");
    try{using var output=Execute(meanExecutor,Context(black,mean) with{CancellationToken=new CancellationToken(true)});throw new Exception("取消失败");}
    catch(OperationCanceledException){Check(true,"预处理响应取消请求");}
    foreach(var type in new[]{"uint2","int2","real"})
    {using var image=new HImage();image.GenImageConst(type,128,96);using var output=Execute(meanExecutor,Context(image,mean));using var resultType=output.GetImageType();Check(resultType.S==type,"保留像素类型："+type);}
    for(var i=0;i<30;i++)
    {var output=Execute(grayExecutor,Context(rgb,gray));output.Dispose();var smoothed=Execute(meanExecutor,Context(black,mean));smoothed.Dispose();Check(!output.IsInitialized()&&!smoothed.IsInitialized(),"重复处理输出释放");}

    using var rectangle=new HRegion(25d,25d,65d,75d);using var target=rectangle.PaintRegion(black,255d,"fill");using var color=target.Compose3(target,black);
    var imagePath=Path.Combine(root,"input.png");color.WriteImage("png",0,imagePath);
    var reader=new NodeInstance{TypeId=HalconNodeProvider.ImageRead,DisplayName="读取图像",X=20,Y=110,Parameters=new(){{"path",J(imagePath)}}};
    var threshold=new NodeInstance{TypeId=HalconNodeProvider.Threshold,DisplayName="二值化",X=770,Y=110,Parameters=new(){{"minimum",J(128d)},{"maximum",J(255d)}}};
    var blob=new NodeInstance{TypeId=HalconNodeProvider.BlobAnalysis,DisplayName="Blob 分析",X=1020,Y=110,Parameters=new(){{"minimumArea",J(1d)},{"maximumArea",J(100000d)}}};
    FlowEdge Link(NodeInstance a,NodeInstance b,string port)=>new(Guid.NewGuid(),a.Id,port,b.Id,port);
    var flow=new FlowDocument{Name="预处理验证",Nodes=[reader,gray,mean,threshold,blob],Edges=[Link(reader,gray,"image"),Link(gray,mean,"image"),Link(mean,threshold,"image"),Link(threshold,blob,"region")]};
    var registry=new NodeRegistry();registry.Register(new TrialInputs(),[new HalconImageReadExecutor(),new HalconThresholdExecutor(),new HalconBlobAnalysisExecutor()]);registry.Register(new HalconPreprocessingNodeProvider(),[grayExecutor,meanExecutor]);
    var engine=new WorkflowExecutionEngine(registry,new WorkflowGraphValidator(registry));
    using(var run=engine.RunAsync(flow).GetAwaiter().GetResult())
    {
        Check(run.Status==WorkflowRunStatus.Success,"五节点实际链路成功："+string.Join(";",run.Errors));
        Check(run.NodeResults.Single(n=>n.NodeId==blob.Id).Outputs["count"].GetInt32()==1,"预处理输出可供二值化和 Blob 使用");
        var original=run.SpatialOutputs![reader.Id]["image"];var filtered=run.SpatialOutputs[mean.Id]["image"];
        Check(original.FrameId==filtered.FrameId && original.SpaceId==filtered.SpaceId && !filtered.Annotated && filtered.Count==1,"保留同帧坐标空间和无标注属性");
        var objects=run.RuntimeOutputs!.Values.SelectMany(v=>v.Values).OfType<HObject>().ToArray();run.Dispose();Check(objects.All(o=>!o.IsInitialized()),"五节点原生资源整体释放");
    }
    using(var failed=engine.RunAsync(flow with{Nodes=[reader,gray,mean with{Parameters=new(){{"maskWidth",J(2)}}},threshold,blob]}).GetAwaiter().GetResult())
        Check(failed.Status==WorkflowRunStatus.Failed && failed.NodeResults.Single(n=>n.NodeId==blob.Id).Status==NodeExecutionStatus.Skipped && !failed.RuntimeOutputs!.ContainsKey(mean.Id),"滤波失败阻断下游且不输出旧图");
    var store=new ProjectStore();var workspace=store.CreateProject(Path.Combine(root,"灰度滤波.hvproj"),"灰度与滤波验证");store.SaveProject(workspace,[flow]);
    Check(store.OpenProject(workspace.ProjectFilePath).Project.Flows.Single().Nodes.Single(n=>n.Id==mean.Id).Parameters["maskWidth"].GetInt32()==3,"参数接线保存恢复");
    File.WriteAllText(Path.Combine(root,"summary.json"),JsonSerializer.Serialize(new{count=checks.Count,checks},new JsonSerializerOptions{WriteIndented=true}));Console.WriteLine($"PASS {checks.Count} 项预处理检查");return 0;
}
catch(Exception error){File.WriteAllText(Path.Combine(root,"error.txt"),error.ToString());Console.Error.WriteLine(error);return 1;}
sealed class TrialInputs : INodeDefinitionProvider
{public IEnumerable<NodeDefinition> GetDefinitions()=>new HalconNodeProvider().GetDefinitions().Where(n=>n.TypeId is HalconNodeProvider.ImageRead or HalconNodeProvider.Threshold or HalconNodeProvider.BlobAnalysis);}

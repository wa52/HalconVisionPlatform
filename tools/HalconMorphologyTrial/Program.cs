using System.IO;
using System.Text.Json;
using HalconDotNet;
using HalconVision.Application;
using HalconVision.Domain;
using HalconVision.Halcon;
using HalconVision.Persistence;

if(args.Length!=1 || Directory.Exists(args[0])) return 2;
var root=Path.GetFullPath(args[0]);Directory.CreateDirectory(root);
var checks=new List<string>();
void Check(bool ok,string label){if(!ok)throw new Exception(label);checks.Add(label);}
JsonElement J<T>(T value)=>JsonSerializer.SerializeToElement(value);
var definition=new HalconMorphologyNodeProvider().GetDefinitions().Single();
var node=new NodeInstance{TypeId=definition.TypeId,DisplayName=definition.DisplayName,X=620,Y=120,
    Parameters=definition.Parameters.ToDictionary(p=>p.Id,p=>p.DefaultValue!.Value)};
NodeExecutionContext Context(HRegion region,NodeInstance? config=null)=>new(config??node,
    new Dictionary<string,JsonElement>{{"region",J(new{width=160,height=120,count=1})}},default,_=>{},
    new Dictionary<string,object?>{{"region",region}});
NodeExecutionOutput Run(HRegion region,NodeInstance? config=null)=>new HalconMorphologyExecutor().ExecuteAsync(Context(region,config)).GetAwaiter().GetResult();
void Release(NodeExecutionOutput output){var region=(HRegion)output.RuntimePorts!["region"]!;region.Dispose();Check(!region.IsInitialized(),"输出区域释放");}
NodeInstance Config(params (string key,object value)[] settings){var copy=node with{Parameters=new(node.Parameters)};foreach(var s in settings)copy.Parameters[s.key]=J(s.value);return copy;}
try
{
    using var block=new HRegion(20d,20d,70d,70d);
    using var noise=new HRegion(95d,95d,96d,96d);
    using var noisy=block.Union2(noise);
    var original=noisy.AreaCenter(out double _,out double _);
    var cleaned=Run(noisy);Check(cleaned.Ports["count"].GetInt32()==1,"开运算移除独立小噪点");
    Check(cleaned.Ports["area"].GetDouble()<original && noisy.AreaCenter(out double _,out double _)==original,"结果改变且输入保持完整");Release(cleaned);
    using var hole=new HRegion(35d,35d,45d,45d);using var ring=block.Difference(hole);
    var filled=Run(ring,Config(("opening",false),("fillHoles",true)));
    Check(filled.Ports["area"].GetDouble()==2601,"填孔恢复完整矩形面积");Release(filled);
    using var right=new HRegion(20d,73d,70d,100d);using var gap=block.Union2(right);
    var joined=Run(gap,Config(("opening",false),("closing",true)));
    Check(joined.Ports["count"].GetInt32()==1,"闭运算连接小断口");Release(joined);
    var unchanged=Run(noisy,Config(("opening",false)));
    Check(unchanged.Ports["area"].GetDouble()==original,"关闭全部处理保持区域");Release(unchanged);
    using var empty=new HRegion();empty.GenEmptyRegion();var emptyResult=Run(empty);
    Check(emptyResult.Ports["count"].GetInt32()==0 && emptyResult.Ports["area"].GetDouble()==0,"空区域返回零面积零连通域");Release(emptyResult);
    foreach(var bad in new[]{0d,101d,double.NaN})
    {
        if(double.IsNaN(bad))continue;
        try{var output=Run(block,Config(("radius",bad)));Release(output);throw new Exception("半径未拒绝");}
        catch(InvalidDataException){Check(true,"非法半径拒绝："+bad);}
    }
    try{var output=new HalconMorphologyExecutor().ExecuteAsync(Context(block) with{CancellationToken=new CancellationToken(true)}).GetAwaiter().GetResult();Release(output);throw new Exception("取消未生效");}
    catch(OperationCanceledException){Check(true,"取消请求生效");}
    using var outside=new HRegion(-5d,-5d,10d,10d);var clipped=Run(outside,Config(("opening",false)));
    Check(clipped.Ports["area"].GetDouble()==121,"输出区域裁到图像范围");Release(clipped);
    foreach(var invalid in new[]{Context(block,Config(("opening","true"))),Context(block) with{RuntimeInputs=null},
        Context(block) with{InputFrames=new Dictionary<string,FrameReference>{{"region",new FrameReference(Guid.NewGuid(),Guid.NewGuid(),Guid.NewGuid(),"region",Guid.NewGuid(),160,120,2,false,false,"test")}}}})
    {
        try{var output=new HalconMorphologyExecutor().ExecuteAsync(invalid).GetAwaiter().GetResult();Release(output);throw new Exception("非法输入未拒绝");}
        catch(InvalidDataException){Check(true,"非法布尔/缺失输入/多帧区域拒绝");}
    }
    for(var i=0;i<40;i++)Release(Run(noisy));

    using var black=new HImage();black.GenImageConst("byte",160,120);
    using var painted=noisy.PaintRegion(black,255d,"fill");var imagePath=Path.Combine(root,"input.png");painted.WriteImage("png",0,imagePath);
    var reader=new NodeInstance{TypeId=HalconNodeProvider.ImageRead,DisplayName="读取图像",X=30,Y=120,Parameters=new(){{"path",J(imagePath)}}};
    var threshold=new NodeInstance{TypeId=HalconNodeProvider.Threshold,DisplayName="二值化",X=320,Y=120,Parameters=new(){{"minimum",J(128d)},{"maximum",J(255d)}}};
    var blob=new NodeInstance{TypeId=HalconNodeProvider.BlobAnalysis,DisplayName="Blob 分析",X=920,Y=120,Parameters=new(){{"minimumArea",J(1d)},{"maximumArea",J(100000d)}}};
    var flow=new FlowDocument{Name="区域去噪验证",Nodes=[reader,threshold,node,blob],Edges=[new(Guid.NewGuid(),reader.Id,"image",threshold.Id,"image"),new(Guid.NewGuid(),threshold.Id,"region",node.Id,"region"),new(Guid.NewGuid(),node.Id,"region",blob.Id,"region")]};
    var registry=new NodeRegistry();registry.Register(new MorphologyTrialInputs(),[new HalconImageReadExecutor(),new HalconThresholdExecutor(),new HalconBlobAnalysisExecutor()]);registry.Register(new HalconMorphologyNodeProvider(),[new HalconMorphologyExecutor()]);
    var engine=new WorkflowExecutionEngine(registry,new WorkflowGraphValidator(registry));
    using(var run=engine.RunAsync(flow).GetAwaiter().GetResult())
    {
        Check(run.Status==WorkflowRunStatus.Success,"读图→二值化→形态学→Blob 实际流程成功："+string.Join(";",run.Errors));
        Check(run.NodeResults.Single(n=>n.NodeId==blob.Id).Outputs["count"].GetInt32()==1,"下游 Blob 得到去噪结果");
        var objects=run.RuntimeOutputs!.Values.SelectMany(v=>v.Values).OfType<HObject>().ToArray();run.Dispose();Check(objects.All(o=>!o.IsInitialized()),"流程所有图像区域资源释放");
    }
    using(var failed=engine.RunAsync(flow with{Nodes=[reader,threshold,Config(("radius",0d)),blob]}).GetAwaiter().GetResult())
    {
        Check(failed.Status==WorkflowRunStatus.Failed && failed.NodeResults.Single(n=>n.NodeId==blob.Id).Status==NodeExecutionStatus.Skipped,"形态学失败阻断下游 Blob");
        Check(!failed.RuntimeOutputs!.ContainsKey(node.Id) && !failed.RuntimeOutputs.ContainsKey(blob.Id),"失败没有旧形态学或 Blob 输出");
    }
    var store=new ProjectStore();var workspace=store.CreateProject(Path.Combine(root,"区域形态学.hvproj"),"区域形态学验证");store.SaveProject(workspace,[flow]);
    Check(store.OpenProject(workspace.ProjectFilePath).Project.Flows.Single().Nodes.Single(n=>n.Id==node.Id).Parameters["radius"].GetDouble()==3.5,"新节点参数接线保存恢复");
    File.WriteAllText(Path.Combine(root,"summary.json"),JsonSerializer.Serialize(new{count=checks.Count,checks},new JsonSerializerOptions{WriteIndented=true}));Console.WriteLine($"PASS {checks.Count} 项形态学检查");return 0;
}
catch(Exception error){File.WriteAllText(Path.Combine(root,"error.txt"),error.ToString());Console.Error.WriteLine(error);return 1;}

sealed class MorphologyTrialInputs : INodeDefinitionProvider
{
    public IEnumerable<NodeDefinition> GetDefinitions()=>new HalconNodeProvider().GetDefinitions()
        .Where(n=>n.TypeId is HalconNodeProvider.ImageRead or HalconNodeProvider.Threshold or HalconNodeProvider.BlobAnalysis);
}

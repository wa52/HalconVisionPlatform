using System.Text.Json;
using HalconVision.Domain;
using HalconVision.Persistence;
using HalconVision.Application;

if (args.Length != 1 || Directory.Exists(args[0])) return 2;
var root = Path.GetFullPath(args[0]); Directory.CreateDirectory(root);
var checks = new List<string>();
void Check(bool value,string text) { if(!value)throw new Exception(text); checks.Add(text); }
void Reject(Action action,string text) { try { action(); } catch(Exception error) when(error is IOException or InvalidDataException) {checks.Add(text);return;} throw new Exception(text); }
try
{
    var store=new WorkflowRunArchiveStore();var node=new NodeInstance{DisplayName="测量",TypeId="fixture"};var flow=new FlowDocument{Nodes=[node]};
    var now=DateTime.UtcNow;var project=Guid.NewGuid();
    WorkflowExecutionRun Run(WorkflowRunStatus state)=>new(Guid.NewGuid(),flow.Id,now,now,state,
        [new(node.Id,node.DisplayName,NodeExecutionStatus.Success,now,now,1,new Dictionary<string,JsonElement>{{"length",JsonSerializer.SerializeToElement(15d)}},null)],[],[],
        RuntimeOutputs:new Dictionary<Guid,IReadOnlyDictionary<string,object?>>{{node.Id,new Dictionary<string,object?>{{"native",new NativeProbe()}}}});
    foreach(var state in Enum.GetValues<WorkflowRunStatus>())
    {
        using var run=Run(state);var path=store.Save(root,project,"检查项目",flow,run);var restored=store.Read(path);
        Check(restored.RunId==run.Id&&restored.Status==state&&restored.NodeResults[0].Outputs["length"].GetDouble()==15,"结果恢复 "+state);
        Check(restored.Flow.Nodes[0].Id==node.Id,"配置快照恢复 "+state);
        var before=File.ReadAllBytes(path);Reject(()=>store.Save(root,project,"检查项目",flow,run),"同轮归档拒绝覆盖 "+state);Check(before.SequenceEqual(File.ReadAllBytes(path)),"旧归档保持完整 "+state);
        var envelope=JsonSerializer.Deserialize<Dictionary<string,JsonElement>>(File.ReadAllText(path))!;
        envelope["Data"]=JsonSerializer.SerializeToElement(envelope["Data"].GetString()!.Replace("检查项目","篡改项目"));
        // Serializer escapes Chinese, so use an ASCII value that is definitely present.
        envelope["Data"]=JsonSerializer.SerializeToElement(envelope["Data"].GetString()!.Replace("15","16"));
        var changed=Path.Combine(root,Guid.NewGuid()+".json");File.WriteAllText(changed,JsonSerializer.Serialize(envelope));Reject(()=>store.Read(changed),"篡改数据拒绝 "+state);
    }
    using(var run=Run(WorkflowRunStatus.Success))
    {
        Reject(()=>store.Save(root,project,"检查项目",flow with{Id=Guid.NewGuid()},run),"跨流程拒绝");
        Reject(()=>store.Save(root,Guid.Empty,"检查项目",flow,run),"空项目身份拒绝");
        Reject(()=>store.Save(root,project,"检查项目",flow,run with{NodeResults=[run.NodeResults[0] with{Status=NodeExecutionStatus.Running}]}),"未完成节点拒绝");
    }
    var damaged=Path.Combine(root,"damaged.json");File.WriteAllText(damaged,"{");Reject(()=>store.Read(damaged),"坏JSON拒绝");
    var original=Path.Combine(root,"原图.bin"); File.WriteAllText(original,"first");
    var imageNode=new NodeInstance { TypeId="halcon.image-read", Parameters=new(){{"path",JsonSerializer.SerializeToElement(original)}} };
    var resourceFlow=flow with { Nodes=[imageNode] };
    var fingerprints=ArchiveResourceFingerprints.Capture(resourceFlow);
    Check(fingerprints.Count==1 && fingerprints[0].Status=="已记录" && ArchiveResourceFingerprints.Verify(fingerprints[0])=="一致","原图指纹记录与验证");
    File.WriteAllText(original,"other");
    Check(ArchiveResourceFingerprints.Verify(fingerprints[0])=="文件已变化","相同长度内容替换可发现");
    File.Delete(original);
    Check(ArchiveResourceFingerprints.Verify(fingerprints[0]).StartsWith("不可读取"),"原图缺失可发现");
    Check(ArchiveResourceFingerprints.Capture(resourceFlow)[0].Sha256 is null,"缺失资源不伪造指纹");
    imageNode.Parameters["path"]=JsonSerializer.SerializeToElement("relative.png");
    Check(ArchiveResourceFingerprints.Capture(resourceFlow)[0].Status=="相对路径未解析","相对路径不依赖当前工作目录");
    imageNode.Parameters["path"]=JsonSerializer.SerializeToElement(root);
    Check(ArchiveResourceFingerprints.Capture(resourceFlow)[0].Status=="目录未展开","不擅自选取文件夹第一张");
    Check(ArchiveResourceFingerprints.Capture(resourceFlow with{Nodes=[imageNode with{Enabled=false}]}).Count==0,"禁用节点不读取资源");
    var large=Path.Combine(root,"large.bin");
    using(var stream=File.Create(large)) stream.SetLength(ArchiveResourceFingerprints.MaximumTotalBytes+1);
    imageNode.Parameters["path"]=JsonSerializer.SerializeToElement(large);
    Check(ArchiveResourceFingerprints.Capture(resourceFlow)[0].Status=="超过本轮指纹读取预算","超大资源预算拒绝");
    File.Delete(large);
    File.WriteAllText(original,"loaded");
    LoadedFileResource loadedFile;
    using(var lease=LoadedFileLease.Open([original]))
    {
        loadedFile=lease.Files.Single();
        Reject(()=>File.WriteAllText(original,"change"),"加载租约期间拒绝写入");
        Reject(()=>File.Delete(original),"加载租约期间拒绝删除");
        using var reader=File.OpenRead(original);
        Check(reader.Length==loadedFile.Length,"加载租约允许原生读取所需的并发读");
    }
    File.WriteAllText(original,"change");
    Check(File.ReadAllText(original)=="change","租约释放后文件可修改");
    using(var cancellation=new CancellationTokenSource())
    {
        cancellation.Cancel();
        try { using var lease=LoadedFileLease.Open([original],cancellation.Token); throw new Exception("取消未生效"); }
        catch(OperationCanceledException){Check(true,"加载指纹支持取消");}
    }
    imageNode.Parameters["path"]=JsonSerializer.SerializeToElement(original);
    using(var loadedRun=new WorkflowExecutionRun(Guid.NewGuid(),resourceFlow.Id,now,now,WorkflowRunStatus.Success,
        [new(imageNode.Id,"原图",NodeExecutionStatus.Success,now,now,1,new Dictionary<string,JsonElement>
        {{"image",JsonSerializer.SerializeToElement(new {loadedResources=new[]{loadedFile}})}},null)],[],[]))
    {
        var saved=store.Read(store.Save(root,project,"加载身份",resourceFlow,loadedRun));
        Check(saved.ExecutionResources?.Single().Sha256==loadedFile.Sha256 && saved.Resources?.Count==0,"归档保留加载身份且不重新哈希替换后的文件");
        Check(ArchiveResourceFingerprints.Verify(saved.ExecutionResources!.Single())=="文件已变化","加载版本与当前文件变化可区分");
        var invalidFile=loadedFile with{Sha256="bad"};
        var invalidResult=loadedRun.NodeResults[0] with{Outputs=new Dictionary<string,JsonElement>{{"image",JsonSerializer.SerializeToElement(new{loadedResources=new[]{invalidFile}})}}};
        Reject(()=>store.Save(root,project,"无效指纹",resourceFlow,loadedRun with{Id=Guid.NewGuid(),NodeResults=[invalidResult]}),"无效执行指纹拒绝保存");
    }
    var modelNode=new NodeInstance{TypeId="halcon.classification",Parameters=new(){{"modelPackage",JsonSerializer.SerializeToElement(Path.Combine(root,"model.hdl"))}}};
    File.WriteAllText(Path.Combine(root,"model.hdl"),"model");
    var modelResources=ArchiveResourceFingerprints.Capture(flow with{Nodes=[modelNode]});
    Check(modelResources.Count==5 && modelResources.Single(x=>Path.GetFileName(x.Path)=="model.hdl").Sha256 is not null,"模型入口解析固定资源且记录缺失成员");
    imageNode.Parameters["path"]=JsonSerializer.SerializeToElement(Path.Combine(root,"missing.png"));
    using(var resourceRun=new WorkflowExecutionRun(Guid.NewGuid(),resourceFlow.Id,now,now,WorkflowRunStatus.Success,[],[],[]))
    {
        var saved=store.Read(store.Save(root,project,"资源测试",resourceFlow,resourceRun));
        Check(saved.Resources?.Count==1 && saved.Resources[0].Sha256 is null,"资源状态随归档保存恢复且不阻断记录");
    }
    Check(!Directory.GetFiles(root,"*.tmp").Any(),"没有残留临时文件");
    File.WriteAllText(Path.Combine(root,"summary.json"),JsonSerializer.Serialize(new{count=checks.Count,checks},new JsonSerializerOptions{WriteIndented=true}));
    Console.WriteLine($"PASS {checks.Count} 项归档检查");return 0;
}
catch(Exception error){File.WriteAllText(Path.Combine(root,"error.txt"),error.ToString());Console.Error.WriteLine(error);return 1;}
sealed class NativeProbe { public string Value=>throw new Exception("原生运行数据不应被序列化"); }

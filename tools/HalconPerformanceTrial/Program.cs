using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;
using HalconDotNet;
using HalconVision.Application;
using HalconVision.Domain;
using HalconVision.Halcon;

if(args.Length!=2)return 2;
var root=Path.GetFullPath(args[0]);Directory.CreateDirectory(root);
var report=Path.Combine(root,args[1]+".json");if(File.Exists(report))return 2;
Guid Id(int i)=>Guid.Parse($"00000000-0000-0000-0000-{i:D12}");
JsonElement J<T>(T value)=>JsonSerializer.SerializeToElement(value);
var rows=new List<object>();
try
{
    var registry=new NodeRegistry();registry.Register(new BuiltInTestNodeProvider(),[new ConstantTextExecutor(),new PassThroughExecutor(),new LogValueExecutor()]);
    registry.Register(new ImageProvider(),[new HalconImageReadExecutor(),new HalconThresholdExecutor(),new HalconBlobAnalysisExecutor()]);
    registry.Register(new HalconPreprocessingNodeProvider(),[new HalconGrayscaleExecutor(),new HalconMeanFilterExecutor()]);
    var engine=new WorkflowExecutionEngine(registry,new WorkflowGraphValidator(registry));
    var nodes=Enumerable.Range(1,32).Select(i=>new NodeInstance{Id=Id(i),TypeId=i==1?BuiltInTestNodeProvider.ConstantText:BuiltInTestNodeProvider.PassThrough,DisplayName="N"+i,Parameters=i==1?new(){{"value",J("payload")}}:new()}).ToList();
    var chain=new FlowDocument{Id=Id(90),Nodes=nodes,Edges=Enumerable.Range(1,31).Select(i=>new FlowEdge(Id(100+i),Id(i),i==1?"text":"output",Id(i+1),"input")).ToList()};
    Measure("32-node-managed",chain,1000,r=>{if(r.NodeResults.Last().Outputs["output"].GetString()!="payload")throw new Exception("结果不一致");});
    var file=Path.Combine(root,"fixture.bmp");
    if(!File.Exists(file))
    {using var blank=new HImage();blank.GenImageConst("byte",2592,1944);using var region=new HRegion(400d,500d,1400d,1800d);using var image=region.PaintRegion(blank,255d,"fill");image.WriteImage("bmp",0,file);}
    var read=new NodeInstance{Id=Id(201),TypeId=HalconNodeProvider.ImageRead,DisplayName="读取图像",Parameters=new(){{"path",J(file)}}};
    var gray=new NodeInstance{Id=Id(202),TypeId=HalconPreprocessingNodeProvider.Grayscale,DisplayName="灰度化"};
    var mean=new NodeInstance{Id=Id(203),TypeId=HalconPreprocessingNodeProvider.MeanFilter,DisplayName="均值滤波",Parameters=new(){{"maskWidth",J(3)},{"maskHeight",J(3)}}};
    var threshold=new NodeInstance{Id=Id(204),TypeId=HalconNodeProvider.Threshold,DisplayName="二值化",Parameters=new(){{"minimum",J(128d)},{"maximum",J(255d)}}};
    var blob=new NodeInstance{Id=Id(205),TypeId=HalconNodeProvider.BlobAnalysis,DisplayName="Blob",Parameters=new(){{"minimumArea",J(1d)},{"maximumArea",J(10000000d)}}};
    var pipeline=new FlowDocument{Id=Id(210),Nodes=[read,gray,mean,threshold,blob],Edges=[new(Id(211),read.Id,"image",gray.Id,"image"),new(Id(212),gray.Id,"image",mean.Id,"image"),new(Id(213),mean.Id,"image",threshold.Id,"image"),new(Id(214),threshold.Id,"region",blob.Id,"region")]};
    Measure("2592x1944-read-gray-mean-threshold-blob",pipeline,1000,r=>{if(r.NodeResults.Last().Outputs["count"].GetInt32()!=1)throw new Exception("Blob 数量不一致");});
    File.WriteAllText(report,JsonSerializer.Serialize(new{variant=args[1],runtime=Environment.Version.ToString(),os=Environment.OSVersion.ToString(),cpu=Environment.GetEnvironmentVariable("PROCESSOR_IDENTIFIER"),logicalProcessors=Environment.ProcessorCount,
        assemblySha256=Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(typeof(WorkflowExecutionEngine).Assembly.Location))),fixtureSha256=Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(file))),warmup=20,notes="CPU engine wall includes validation, signatures, file hash/read/decode, algorithms, result evaluation and disposal; excludes WPF rendering, archive, camera and PLC. Warm filesystem cache.",rows},new JsonSerializerOptions{WriteIndented=true}));
    return 0;

    void Measure(string name,FlowDocument flow,int iterations,Action<WorkflowExecutionRun> verify)
    {
        string? expected=null;
        void Check(WorkflowExecutionRun run)
        {
            if(run.Status!=WorkflowRunStatus.Success)throw new Exception(string.Join(";",run.Errors));verify(run);
            var identity=run.Inspection?.ConfigurationIdentity;
            expected ??= identity;if(identity!=expected)throw new Exception("配置身份跨轮变化");
        }
        var cold=Stopwatch.StartNew();using(var run=engine.RunAsync(flow).GetAwaiter().GetResult())Check(run);cold.Stop();
        for(var i=0;i<20;i++){using var run=engine.RunAsync(flow).GetAwaiter().GetResult();Check(run);}
        var samples=new double[iterations];var perNode=new Dictionary<string,List<double>>();
        for(var i=0;i<iterations;i++)
        {
            var clock=Stopwatch.StartNew();using(var run=engine.RunAsync(flow).GetAwaiter().GetResult())
            {Check(run);foreach(var result in run.NodeResults){if(!perNode.TryGetValue(result.NodeName,out var list))perNode[result.NodeName]=list=[];list.Add(result.ElapsedMilliseconds);}}
            clock.Stop();samples[i]=clock.Elapsed.TotalMilliseconds;
        }
        Array.Sort(samples);double P(double q)=>samples[(int)Math.Ceiling(q*iterations)-1];
        rows.Add(new{name,iterations,coldMs=cold.Elapsed.TotalMilliseconds,p50Ms=P(.5),p95Ms=P(.95),p99Ms=P(.99),maxMs=samples[^1],meanMs=samples.Average(),configurationIdentity=expected,
            nodeMeanMs=perNode.ToDictionary(p=>p.Key,p=>p.Value.Average())});
        Console.WriteLine($"{name}: P50={P(.5):F3} P95={P(.95):F3} P99={P(.99):F3} ms, {iterations} runs");
    }
}
catch(Exception error){File.WriteAllText(Path.Combine(root,args[1]+"-error.txt"),error.ToString());Console.Error.WriteLine(error);return 1;}
sealed class ImageProvider:INodeDefinitionProvider
{public IEnumerable<NodeDefinition> GetDefinitions()=>new HalconNodeProvider().GetDefinitions().Where(n=>n.TypeId is HalconNodeProvider.ImageRead or HalconNodeProvider.Threshold or HalconNodeProvider.BlobAnalysis);}

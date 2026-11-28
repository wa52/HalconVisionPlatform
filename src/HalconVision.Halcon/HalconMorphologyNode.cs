using System.Text.Json;
using HalconDotNet;
using HalconVision.Application;
using HalconVision.Domain;

namespace HalconVision.Halcon;

public sealed class HalconMorphologyNodeProvider : INodeDefinitionProvider
{
    public const string TypeId = "halcon.region-morphology";
    public IEnumerable<NodeDefinition> GetDefinitions()
    {
        yield return new(TypeId, 1, "图像处理", "区域形态学",
            "合并输入区域，依次进行圆形开运算、闭运算及填孔；结果限制在原图范围内，再交给 Blob 分析。",
            [new("region", "输入区域", PortDirection.Input, "halcon.region", Required: true),
             new("region", "处理区域", PortDirection.Output, "halcon.region"),
             new("area", "总面积（像素²）", PortDirection.Output, "number", Unit: "px²"),
             new("count", "连通域数量", PortDirection.Output, "number")],
            [new("opening", "开运算 · 去除小噪点", "bool", true, JsonSerializer.SerializeToElement(true)),
             new("closing", "闭运算 · 连接小断口", "bool", true, JsonSerializer.SerializeToElement(false)),
             new("radius", "圆形半径（像素，0.5–100）", "number", true, JsonSerializer.SerializeToElement(3.5)),
             new("fillHoles", "填充封闭孔洞", "bool", true, JsonSerializer.SerializeToElement(false))]);
    }
}

public sealed class HalconMorphologyExecutor : INodeExecutor
{
    public string TypeId => HalconMorphologyNodeProvider.TypeId;
    public int Version => 1;
    public ValueTask<NodeExecutionOutput> ExecuteAsync(NodeExecutionContext context)
    {
        context.CancellationToken.ThrowIfCancellationRequested();
        if (context.RuntimeInputs is null || !context.RuntimeInputs.TryGetValue("region", out var value) || value is not HRegion input)
            throw new InvalidDataException("区域形态学未收到 HALCON 区域，请连接二值化或区域输出。");
        var opening = Boolean("opening", true); var closing = Boolean("closing", false); var fill = Boolean("fillHoles", false);
        var radius = 3.5;
        if (context.Node.Parameters.TryGetValue("radius", out var radiusValue) &&
            (radiusValue.ValueKind != JsonValueKind.Number || !radiusValue.TryGetDouble(out radius)))
            throw new InvalidDataException("形态学半径必须是数字。");
        if (!double.IsFinite(radius) || radius < .5 || radius > 100)
            throw new InvalidDataException("形态学半径必须在 0.5–100 像素范围内。");
        var dimensions = HalconThresholdExecutor.ReadImageDimensions(context, "region");
        if (context.InputFrames?.TryGetValue("region", out var frame) == true && frame.Count != 1)
            throw new InvalidDataException("区域形态学只处理同一帧区域；请使用连续运行逐张处理图像。");
        if (dimensions.Width <= 0 || dimensions.Height <= 0) throw new InvalidDataException("输入区域图像尺寸无效。");
        using var bounds = new HRegion(0d, 0d, dimensions.Height - 1d, dimensions.Width - 1d);
        HRegion? current = null;
        try
        {
            if (input.CountObj() == 0) { current = new HRegion(); current.GenEmptyRegion(); }
            else current = input.Union1();
            Replace(current.Intersection(bounds));
            if (opening) Replace(current.OpeningCircle(radius));
            if (closing) Replace(current.ClosingCircle(radius));
            if (fill) Replace(current.FillUp());
            Replace(current.Intersection(bounds));
            context.CancellationToken.ThrowIfCancellationRequested();
            var area = current.AreaCenter(out double _, out double _);
            using var connected = current.Connection();
            var count = area > 0 ? connected.CountObj() : 0;
            var ports = new Dictionary<string, JsonElement>
            {
                ["region"] = JsonSerializer.SerializeToElement(new { width = dimensions.Width, height = dimensions.Height, count = 1, area, opening, closing, fillHoles = fill, radius }),
                ["area"] = JsonSerializer.SerializeToElement(area), ["count"] = JsonSerializer.SerializeToElement(count)
            };
            context.Log($"HALCON 区域形态学：开={opening}，闭={closing}，填孔={fill}，半径={radius}，面积={area}，连通域={count}。");
            var output = new NodeExecutionOutput(ports, new Dictionary<string, object?> { ["region"] = current });
            current = null; return ValueTask.FromResult(output);
        }
        finally { current?.Dispose(); }

        void Replace(HRegion next) { var old = current; current = next; old?.Dispose(); }
        bool Boolean(string key, bool fallback)
        {
            if (!context.Node.Parameters.TryGetValue(key, out var parameter)) return fallback;
            return parameter.ValueKind switch { JsonValueKind.True => true, JsonValueKind.False => false,
                _ => throw new InvalidDataException($"形态学参数 {key} 必须为布尔值。") };
        }
    }
}

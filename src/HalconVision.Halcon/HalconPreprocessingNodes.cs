using System.Text.Json;
using HalconDotNet;
using HalconVision.Application;
using HalconVision.Domain;

namespace HalconVision.Halcon;

public sealed class HalconPreprocessingNodeProvider : INodeDefinitionProvider
{
    public const string Grayscale = "halcon.grayscale";
    public const string MeanFilter = "halcon.mean-filter";
    public IEnumerable<NodeDefinition> GetDefinitions()
    {
        PortDefinition[] Ports() => [new("image", "输入图像", PortDirection.Input, "halcon.image", Required: true),
            new("image", "处理图像", PortDirection.Output, "halcon.image")];
        yield return new(Grayscale, 1, "图像处理", "灰度化", "RGB 转灰度；单通道图像复制输出。保留尺寸、坐标和有效图像域，不修改输入。", Ports(), []);
        yield return new(MeanFilter, 1, "图像处理", "均值滤波", "使用矩形均值核平滑完整图像。应放在位置矫正之前；保留尺寸和坐标，不修改输入。", Ports(),
            [new("maskWidth", "横向核尺寸（奇数，1–99）", "number", true, JsonSerializer.SerializeToElement(3)),
             new("maskHeight", "纵向核尺寸（奇数，1–99）", "number", true, JsonSerializer.SerializeToElement(3))]);
    }
}

public sealed class HalconGrayscaleExecutor : INodeExecutor
{
    public string TypeId => HalconPreprocessingNodeProvider.Grayscale;
    public int Version => 1;
    public ValueTask<NodeExecutionOutput> ExecuteAsync(NodeExecutionContext context)
    {
        var input = PreprocessingImage.Require(context);
        using var channels = input.CountChannels();
        return PreprocessingImage.Output(context, channels.I == 1 ? input.CopyImage() : input.Rgb1ToGray(), "HALCON 灰度化");
    }
}

public sealed class HalconMeanFilterExecutor : INodeExecutor
{
    public string TypeId => HalconPreprocessingNodeProvider.MeanFilter;
    public int Version => 1;
    public ValueTask<NodeExecutionOutput> ExecuteAsync(NodeExecutionContext context)
    {
        var input = PreprocessingImage.Require(context);
        int Read(string key)
        {
            if (!context.Node.Parameters.TryGetValue(key, out var value)) return 3;
            if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out var number) || number < 1 || number > 99 || number % 2 != 1)
                throw new InvalidDataException("均值滤波核尺寸必须为 1–99 之间的奇数整数。");
            return number;
        }
        var width = Read("maskWidth"); var height = Read("maskHeight");
        input.GetImageSize(out int imageWidth, out int imageHeight);
        using var domain = input.GetDomain();
        using var full = new HRegion(0d, 0d, imageHeight - 1d, imageWidth - 1d);
        using var missing = full.Difference(domain);
        if (missing.AreaCenter(out double _, out double _) != 0)
            throw new InvalidDataException("均值滤波当前仅支持完整图像域，请将滤波放在位置矫正或裁减图像域之前。");
        return PreprocessingImage.Output(context, input.MeanImage(width, height), $"HALCON 均值滤波 {width}×{height}");
    }
}

internal static class PreprocessingImage
{
    public static HImage Require(NodeExecutionContext context)
    {
        context.CancellationToken.ThrowIfCancellationRequested();
        if (context.RuntimeInputs?.GetValueOrDefault("image") is not HImage image || image.CountObj() != 1)
            throw new InvalidDataException("图像预处理需要一张 HALCON 图像，请连接图像节点并逐张运行。");
        using var channels = image.CountChannels();
        if (channels.I is not (1 or 3)) throw new InvalidDataException("图像预处理只支持单通道或 RGB 三通道图像。");
        using var type = image.GetImageType();
        if (type.S is not ("byte" or "uint2" or "int2" or "real"))
            throw new InvalidDataException("图像预处理支持 byte、uint2、int2 和 real 像素类型。");
        image.GetImageSize(out int width, out int height);
        if (context.InputFrames?.GetValueOrDefault("image") is { } frame && (frame.Count != 1 || frame.Width != width || frame.Height != height))
            throw new InvalidDataException("预处理输入与帧尺寸或数量不一致。");
        return image;
    }

    public static ValueTask<NodeExecutionOutput> Output(NodeExecutionContext context, HImage processed, string action)
    {
        HImage? owned = processed;
        try
        {
            context.CancellationToken.ThrowIfCancellationRequested();
            processed.GetImageSize(out int width, out int height);
            using var channels = processed.CountChannels(); using var type = processed.GetImageType();
            context.Log($"{action}：{width}×{height}，{channels.I} 通道，{type.S}。");
            var output = new NodeExecutionOutput(new Dictionary<string, JsonElement>
                { ["image"] = JsonSerializer.SerializeToElement(new { width, height, count = 1, channels = channels.I, pixelType = type.S }) },
                new Dictionary<string, object?> { ["image"] = processed });
            owned = null; return ValueTask.FromResult(output);
        }
        finally { owned?.Dispose(); }
    }
}

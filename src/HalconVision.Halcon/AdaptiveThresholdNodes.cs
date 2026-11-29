using System.Text.Json;
using HalconVision.Application;
using HalconVision.Domain;

namespace HalconVision.Halcon;

public sealed class AdaptiveThresholdNodes : INodeDefinitionProvider
{
    public const string Automatic = "halcon.automatic-threshold";
    public const string Dynamic = "halcon.dynamic-threshold";

    public IEnumerable<NodeDefinition> GetDefinitions()
    {
        PortDefinition[] ports = [new("image", "输入图像", PortDirection.Input, "halcon.image", Required: true),
            new("region", "分割区域", PortDirection.Output, "halcon.region"),
            new("area", "区域面积", PortDirection.Output, "number")];
        var bright = new NodeParameterDefinition("bright", "亮目标（取消为暗目标）", "bool", false, JsonSerializer.SerializeToElement(true));
        var roi = new NodeParameterDefinition("roi", "检测范围", "roiDraw", false, JsonSerializer.SerializeToElement(""));
        yield return new(Automatic, 1, "图像处理", "自动阈值", "按灰度直方图计算全局阈值，可选亮目标或暗目标。", ports, [bright, roi], TaskRoiParameterId: "roi");
        yield return new(Dynamic, 1, "图像处理", "动态阈值", "按局部均值分割亮或暗目标，适用于光照不均。", ports,
            [bright,
             new("windowSize", "局部窗口（奇数，3–99）", "number", true, JsonSerializer.SerializeToElement(15)),
             new("offset", "最小灰度差", "number", true, JsonSerializer.SerializeToElement(10)),
             roi], TaskRoiParameterId: "roi");
    }
}

using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using HalconVision.Application;
using HalconVision.Halcon;

// Read only the declarations. No cameras, native handles, image operators or executors.
INodeDefinitionProvider[] providers =
[
    new HalconNodeProvider(), new HalconCircleNodeProvider(), new AdaptiveThresholdNodes(),
    new HalconMorphologyNodeProvider(), new HalconPreprocessingNodeProvider(),
    new HalconCirclePairNodeProvider(), new HalconLineCircleNodeProvider(),
    new HalconLinePairNodeProvider(), new HalconUnitConversionNodeProvider(), new BuiltInTestNodeProvider()
];
var all = providers.SelectMany(p => p.GetDefinitions()).OrderBy(n => n.TypeId, StringComparer.Ordinal);
var options = new JsonSerializerOptions(JsonSerializerDefaults.Web) {
    Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    Converters = { new JsonStringEnumConverter() }
};
var content = "[\n" + string.Join(",\n", all.Select(node => "  " + JsonSerializer.Serialize(node, options))) + "\n]\n";
if (args.Contains("--check"))
{
    if (File.ReadAllText("src/core/catalog.json").ReplaceLineEndings("\n") != content)
        throw new InvalidDataException("Catalog changed. Regenerate and check editors and tests.");
} else File.WriteAllText("src/core/catalog.json", content);
Console.WriteLine($"Checked {all.Count()} node types, {all.Sum(n => n.Parameters.Count)} parameters and {all.Sum(n => n.Ports.Count)} ports.");

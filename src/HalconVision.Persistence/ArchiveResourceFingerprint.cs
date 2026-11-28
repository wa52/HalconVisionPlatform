using System.Security.Cryptography;
using System.Text.Json;
using HalconVision.Domain;

namespace HalconVision.Persistence;

public sealed record ArchiveResourceFingerprint(Guid NodeId, string Role, string Path,
    long? Length, string? Sha256, string Status);

/// <summary>Post-run file observations, not proof of bytes consumed by the execution engine.</summary>
public static class ArchiveResourceFingerprints
{
    public const long MaximumTotalBytes = 256L * 1024 * 1024;

    public static IReadOnlyList<ArchiveResourceFingerprint> Capture(FlowDocument flow)
    {
        var result = new List<ArchiveResourceFingerprint>();
        long remaining = MaximumTotalBytes;
        foreach (var node in flow.Nodes.Where(n => n.Enabled))
        {
            if (node.TypeId == "halcon.image-read") AddParameter(node, "path", "原图");
            if (node.TypeId == "halcon.quick-match") AddParameter(node, "templateImage", "模板");
            if (node.TypeId is "halcon.classification" or "halcon.object-detection" or "halcon.semantic-segmentation")
            {
                if (!TryPath(node, "modelPackage", out var package)) continue;
                if (System.IO.Path.GetFileName(package) is "manifest.json" or "model.hdl")
                    package = System.IO.Path.GetDirectoryName(package)!;
                foreach (var name in new[] { "manifest.json", "model.hdl", "preprocess.hdict", "classes.json", "checksums.json" })
                    Add(node.Id, "模型包", System.IO.Path.Combine(package, name));
            }
        }
        return result;

        void AddParameter(NodeInstance node, string key, string role)
        { if (TryPath(node, key, out var path)) Add(node.Id, role, path); }
        void Add(Guid node, string role, string path)
        {
            long? length = null;
            try
            {
                if (!System.IO.Path.IsPathFullyQualified(path))
                { result.Add(new(node, role, path, null, null, "相对路径未解析")); return; }
                if (Directory.Exists(path))
                { result.Add(new(node, role, path, null, null, "目录未展开")); return; }
                using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
                length = stream.Length;
                if (length > remaining)
                { result.Add(new(node, role, path, length, null, "超过本轮指纹读取预算")); return; }
                remaining -= length.Value;
                var hash = Convert.ToHexString(SHA256.HashData(stream));
                result.Add(new(node, role, path, length, hash, "已记录"));
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
            { result.Add(new(node, role, path, length, null, "不可读取：" + error.Message)); }
        }
    }

    public static string Verify(ArchiveResourceFingerprint resource)
    {
        if (resource.Sha256 is null) return "未记录指纹，不能验证";
        if (resource.Length is null or < 0) return "指纹大小无效";
        if (resource.Length > MaximumTotalBytes) return "超过校验读取预算";
        if (!System.IO.Path.IsPathFullyQualified(resource.Path)) return "路径无效";
        try
        {
            using var stream = new FileStream(resource.Path, FileMode.Open, FileAccess.Read, FileShare.Read);
            if (stream.Length != resource.Length) return "文件已变化";
            return Convert.ToHexString(SHA256.HashData(stream)) == resource.Sha256 ? "一致" : "文件已变化";
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
        { return "不可读取：" + error.Message; }
    }

    private static bool TryPath(NodeInstance node, string key, out string path)
    {
        path = node.Parameters.TryGetValue(key, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()?.Trim() ?? "" : "";
        return path.Length > 0;
    }
}

using System.Security.Cryptography;
using System.Buffers;
using HalconVision.Domain;

namespace HalconVision.Application;

/// <summary>Keep the lease alive until the native reader has finished loading every listed file.</summary>
public sealed class LoadedFileLease : IDisposable
{
    private readonly List<FileStream> _streams = [];
    public IReadOnlyList<LoadedFileResource> Files { get; private set; } = [];

    public static LoadedFileLease Open(IEnumerable<string> paths, CancellationToken cancellation = default)
    {
        var lease = new LoadedFileLease();
        try
        {
            var files = new List<LoadedFileResource>();
            foreach (var path in paths.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                cancellation.ThrowIfCancellationRequested();
                var fullPath = Path.GetFullPath(path);
                var stream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read);
                lease._streams.Add(stream);
                using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
                var buffer = ArrayPool<byte>.Shared.Rent(128 * 1024);
                try
                {
                    int count;
                    while ((count = stream.Read(buffer, 0, 128 * 1024)) > 0)
                    { cancellation.ThrowIfCancellationRequested(); hash.AppendData(buffer, 0, count); }
                }
                finally { ArrayPool<byte>.Shared.Return(buffer); }
                files.Add(new(fullPath, stream.Length, Convert.ToHexString(hash.GetHashAndReset())));
            }
            lease.Files = files.AsReadOnly();
            return lease;
        }
        catch { lease.Dispose(); throw; }
    }

    public void Dispose()
    {
        foreach (var stream in _streams) stream.Dispose();
        _streams.Clear();
    }
}

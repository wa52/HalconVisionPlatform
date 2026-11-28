namespace HalconVision.Domain;

/// <summary>File bytes fingerprinted while write/delete sharing was denied during loading.</summary>
public sealed record LoadedFileResource(string Path, long Length, string Sha256);

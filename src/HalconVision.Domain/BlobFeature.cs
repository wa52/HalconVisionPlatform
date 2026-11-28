namespace HalconVision.Domain;

public sealed record BlobFeature(int Index, int SourceIndex, double Area, double Row, double Column,
    Rectangle2D Bounds, double Width, double Height, double Circularity, double AspectRatio);

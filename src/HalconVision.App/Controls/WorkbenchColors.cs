using System.Windows.Media;

namespace HalconVision.App;

internal static class WorkbenchColors
{
    private static Brush Get(string role) =>
        (Brush)System.Windows.Application.Current.FindResource($"Workbench{role}Brush");

    public static Brush Canvas => Get("Canvas");
    public static Brush Surface => Get("Surface");
    public static Brush Border => Get("Border");
    public static Brush Raised => Get("Raised");
    public static Brush Muted => Get("Muted");
    public static Brush Text => Get("Text");
    public static Brush Warning => Get("Warning");
    public static Brush Success => Get("Success");
}

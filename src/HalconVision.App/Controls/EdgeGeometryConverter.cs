using System.Globalization;
using System.Windows;
using System.Windows.Data;
using System.Windows.Media;

namespace HalconVision.App;

public sealed class EdgeGeometryConverter : IValueConverter
{
    public object Convert(object value, Type targetType, object parameter, CultureInfo culture)
    {
        if (value is not FlowEdgeViewModel edge) return Geometry.Empty;
        var tangent = Math.Clamp(Math.Abs(edge.X2 - edge.X1) * .48, 30, 145);
        var geometry = new StreamGeometry();
        using (var path = geometry.Open())
        {
            path.BeginFigure(new Point(edge.X1, edge.Y1), false, false);
            path.BezierTo(new Point(edge.X1 + tangent, edge.Y1),
                new Point(edge.X2 - tangent, edge.Y2), new Point(edge.X2, edge.Y2), true, true);
        }
        geometry.Freeze();
        return geometry;
    }

    public object ConvertBack(object value, Type targetType, object parameter, CultureInfo culture) =>
        throw new NotSupportedException();
}

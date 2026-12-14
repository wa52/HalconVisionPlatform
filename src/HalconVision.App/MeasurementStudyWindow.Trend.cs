using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Shapes;

namespace HalconVision.App;

public partial class MeasurementStudyWindow
{
    private void PlotMeasurements()
    {
        Trend.Children.Clear();
        var width = Trend.ActualWidth - 10;
        var height = Trend.ActualHeight - 10;
        if (width <= 0 || height <= 0 || _study is null) return;
        var reference = _study.Settings.ReferenceValue;
        var observations = _rows.TakeLast(30).ToArray();
        var span = observations.Where(o => o.Value.HasValue)
            .Select(o => Math.Abs(o.Value!.Value - reference)).DefaultIfEmpty().Max();
        if (!double.IsFinite(span)) return;
        var ink = (Brush)FindResource("WorkbenchAccentBrush");
        var mid = 5 + height / 2;
        Trend.Children.Add(new Line { X1 = 0, X2 = width + 10, Y1 = mid, Y2 = mid,
            Stroke = Brushes.SlateGray, StrokeDashArray = [4, 3] });
        Point? previous = null;
        for (var i = 0; i < observations.Length; ++i)
        {
            var sample = observations[i];
            if (sample.Value is not double value) { previous = null; continue; }
            var x = 5 + (observations.Length == 1 ? width / 2 : width * i / (observations.Length - 1));
            var y = mid - (span > 0 ? (value - reference) / span * height / 2 : 0);
            if (previous is Point p)
                Trend.Children.Add(new Line { X1 = p.X, X2 = x, Y1 = p.Y, Y2 = y, Stroke = ink, StrokeThickness = 1.5 });
            var mark = new Ellipse { Width = 7, Height = 7, Fill = ink,
                ToolTip = $"第 {sample.Index} 轮 · {value:G9} {_study.Settings.Unit} · 偏差 {value - reference:G6}" };
            Canvas.SetLeft(mark, x - 3.5);
            Canvas.SetTop(mark, y - 3.5);
            Trend.Children.Add(mark);
            previous = new Point(x, y);
        }
    }
}

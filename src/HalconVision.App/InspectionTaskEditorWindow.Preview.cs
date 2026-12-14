using System.IO;
using HalconVision.Domain;
using System.Windows.Threading;
using HalconDotNet;
using HalconVision.Application;
using HalconVision.Halcon;

namespace HalconVision.App;

public partial class InspectionTaskEditorWindow
{
    // Borrow only the current matching frame. The execution service owns the image.
    private void AttachRegionReview(WorkflowExecutionRun? run)
    {
        var pending = false;
        var closed = false;
        void Queue()
        {
            if (pending || closed || !RegionPreview.IsVisible) return;
            pending = true;
            Dispatcher.BeginInvoke(DispatcherPriority.Loaded, new Action(() =>
            {
                pending = false;
                if (closed || !RegionPreview.IsVisible) return;
                try { RenderRegion(run); }
                catch (HalconException) { NoFrame.Text = "图像不可用，请重新运行来源节点。"; }
            }));
        }

        RegionPreview.Loaded += (_, _) => Queue();
        RegionPreview.SizeChanged += (_, _) => Queue();
        RegionPreview.IsVisibleChanged += (_, _) => Queue();
        RegionSource.SelectionChanged += (_, _) => Queue();
        RegionList.SelectionChanged += (_, _) => Queue();
        foreach (var coordinate in new[] { PreviewRowBegin, PreviewColumnBegin, PreviewRowEnd, PreviewColumnEnd })
            coordinate.TextChanged += (_, _) => Queue();
        Closed += (_, _) => { closed = true; RegionPreview.Dispose(); };
    }

    private void RenderRegion(WorkflowExecutionRun? run)
    {
        var window = RegionPreview.HalconWindow;
        if (window is null) return;
        window.ClearWindow();
        FrameNote.Text = "";
        NoFrame.Text = "选择图像来源，运行后可在这里核对区域。";
        if (RegionSource.SelectedItem is not InspectionSourceChoice source || run is null || run.FlowId != _flow.Id) return;
        var frame = run.SpatialOutputs?.GetValueOrDefault(source.NodeId)?.GetValueOrDefault(source.PortId);
        if (frame is not { Annotated: false, Count: 1 } ||
            frame.ConfigurationIdentity != WorkflowConfiguration.NodeSignature(_flow.Document, source.NodeId) ||
            run.RuntimeOutputs?.GetValueOrDefault(source.NodeId)?.GetValueOrDefault(source.PortId) is not HImage image) return;
        image.GetImageSize(out int width, out int height);
        new HalconImagePresenter().Display(image, window, width, height, RegionPreview.ActualWidth, RegionPreview.ActualHeight);
        NoFrame.Text = "";
        FrameNote.Text = $"{width} × {height} px   ·   本轮来源图";
        try
        {
            var top = Parse(PreviewRowBegin.Text);
            var left = Parse(PreviewColumnBegin.Text);
            var bottom = Parse(PreviewRowEnd.Text);
            var right = Parse(PreviewColumnEnd.Text);
            if (top < 0 || left < 0 || top >= bottom || left >= right || bottom >= height || right >= width)
            {
                FrameNote.Text = "请核对区域顺序与图像边界。";
                return;
            }
            window.SetColor("cyan");
            window.SetDraw("margin");
            window.SetLineWidth(2);
            window.DispRectangle1(top, left, bottom, right);
        }
        catch (InvalidDataException) { FrameNote.Text = "请输入完整的行列坐标。"; }
    }
}

using HalconVision.Domain;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace HalconVision.App;

public partial class MainWindow
{
    private void Focus_Changed(object sender, RoutedEventArgs e)
    {
        if (_isDrawingRoi) FinishRoiDrawing();
        ArrangeStudio();
        WorkspaceGrid.UpdateLayout();
        Dispatcher.BeginInvoke(DispatcherPriority.Loaded, new Action(() =>
        {
            if (RuntimeImagePanel.IsVisible && !_closing) ImageFit_Click(this, new RoutedEventArgs());
        }));
    }

    private void Workspace_SizeChanged(object sender, SizeChangedEventArgs e) => ArrangeStudio();

    // Keep the native HALCON window attached while moving it between the inspector and canvas.
    private void ArrangeStudio()
    {
        if (_detectionMode || RuntimeImagePanel is null) return;
        var focus = ImageFocus.IsChecked == true;
        var previewHeight = Math.Clamp(Math.Round(WorkspaceGrid.ActualHeight * .36), 202, 390);
        FlowSelectorLabel.Visibility = DisplayFlowSelector.Visibility = focus ? Visibility.Visible : Visibility.Collapsed;
        NodeSelectorLabel.Visibility = DisplayNodeSelector.Visibility =
            GraphStage.Visibility = CatalogPane.Visibility = focus ? Visibility.Collapsed : Visibility.Visible;
        FocusSteps.Visibility = focus ? Visibility.Visible : Visibility.Collapsed;
        ImageFocus.Content = focus ? "流程编排" : "图像调试";
        if (_focusBeforeTemplate is null) ImageAreaTitle.Text = focus ? "图像工作区" : "节点图像";
        Grid.SetColumn(RuntimeImagePanel, focus ? 2 : 4);
        Grid.SetRowSpan(RuntimeImagePanel, focus && _focusBeforeTemplate is null ? 1 : 3);
        RuntimeImagePanel.VerticalAlignment = focus ? VerticalAlignment.Stretch : VerticalAlignment.Top;
        RuntimeImagePanel.Height = focus ? double.NaN : previewHeight;
        RuntimeImagePanel.Visibility = focus || _rightVisible ? Visibility.Visible : Visibility.Collapsed;
        RightPanel.Margin = new Thickness(0, focus ? 0 : previewHeight, 0, 0);
    }

    private void Result_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (sender is not DataGrid { SelectedItem: NodeExecutionResult result } ||
            _vm.SelectedFlow is not { } flow || _vm.LastRun?.FlowId != flow.Id ||
            !flow.Nodes.Any(n => n.Id == result.NodeId)) return;
        flow.SelectNode(result.NodeId, false);
        StepSelector.ScrollIntoView(flow.SelectedNode);
    }

    private void Step_Changed(object sender, SelectionChangedEventArgs e)
    {
        if (sender is ListBox { IsVisible: true, SelectedItem: FlowNodeViewModel step }
            && _vm.SelectedFlow is { } flow && flow.SelectedNode != step)
        {
            if (_isDrawingRoi) FinishRoiDrawing();
            flow.SelectNode(step.Id, false);
        }
    }
}

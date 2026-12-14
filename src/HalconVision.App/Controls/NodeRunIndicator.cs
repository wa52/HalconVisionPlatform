using System.Globalization;
using System.Windows.Data;
using HalconVision.Domain;

namespace HalconVision.App;

/// <summary>Only reports execution of this node in the displayed flow, never the product verdict.</summary>
public sealed class NodeRunIndicator : IMultiValueConverter
{
    public object Convert(object[] values, Type targetType, object parameter, CultureInfo culture)
    {
        if (values is not [Guid nodeId, Guid flowId, WorkflowExecutionRun run, false] || flowId != run.FlowId)
            return NodeExecutionStatus.Idle;
        return run.NodeResults.FirstOrDefault(result => result.NodeId == nodeId)?.Status
            ?? NodeExecutionStatus.Idle;
    }

    public object[] ConvertBack(object value, Type[] targetTypes, object parameter, CultureInfo culture) =>
        throw new NotSupportedException();
}

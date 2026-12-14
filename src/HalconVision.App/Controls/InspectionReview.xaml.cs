using System.ComponentModel;
using System.Text.Json;
using System.Windows.Controls;
using System.Windows.Media;
using HalconVision.Application;
using HalconVision.Domain;

namespace HalconVision.App;

public partial class InspectionReview : UserControl
{
    private WorkflowWorkspaceViewModel? _source;

    public InspectionReview()
    {
        InitializeComponent();
        IsVisibleChanged += (_, _) => Connect();
        DataContextChanged += (_, _) => Connect();
    }

    private void Connect()
    {
        if (_source != null) _source.PropertyChanged -= Changed;
        _source = IsVisible ? DataContext as WorkflowWorkspaceViewModel : null;
        if (_source != null) _source.PropertyChanged += Changed;
        Refresh();
    }

    private void Changed(object? sender, PropertyChangedEventArgs e)
    {
        if (e.PropertyName == nameof(WorkflowWorkspaceViewModel.ProductVerdictText)) Refresh();
    }

    private void Refresh()
    {
        Tasks.ItemsSource = null;
        EmptyState.Text = "运行流程后查看各项判定与异常原因。";
        if (_source?.SelectedFlow is not { } flow || _source.LastRun?.Inspection is not { } result ||
            result.FlowId != flow.Id || _source.IsRunning && !_source.IsContinuousRunning) return;
        if (result.Verdict == InspectionVerdict.NotConfigured || result.Tasks.Count == 0)
        {
            EmptyState.Text = flow.Document.InspectionTasks.Count == 0 ? "当前流程未配置检测任务。" : "本轮未完成任务判定。";
            return;
        }
        if (result.ConfigurationIdentity != InspectionPlan.ConfigurationIdentity(flow.Document))
        {
            EmptyState.Text = "任务配置已变更，请重新运行。";
            return;
        }
        EmptyState.Text = "";
        var definitions = flow.Document.InspectionTasks.ToDictionary(t => t.Id);
        var outputs = _source.LastRun.NodeResults.ToLookup(n => n.NodeId);
        Tasks.ItemsSource = result.Tasks.Select(t =>
        {
            var (label, ink) = t.Verdict switch
            {
                InspectionVerdict.Ok => ("OK", Brushes.SeaGreen),
                InspectionVerdict.Ng => ("NG", Brushes.Firebrick),
                InspectionVerdict.Error => ("ERROR", Brushes.SaddleBrown),
                _ => ("未判定", Brushes.SlateGray)
            };
            var rules = definitions.TryGetValue(t.TaskId, out var definition)
                ? definition.Rules.Select(rule => Describe(rule, outputs[rule.NodeId].FirstOrDefault())) : [];
            return new { t.Name, t.Reasons, Label = label, Ink = ink,
                Rule = string.Join(Environment.NewLine, rules.Prepend(t.Required ? "必检" : "可选")) };
        }).ToArray();
    }

    private static string Describe(InspectionRule rule, NodeExecutionResult? node)
    {
        var source = rule.PortId + rule.Pointer;
        var measured = "";
        if (node is not null && rule.Pointer.Length == 0 &&
            node.Outputs.TryGetValue(rule.PortId, out var value) &&
            value.ValueKind is JsonValueKind.Number or JsonValueKind.String or JsonValueKind.True or JsonValueKind.False)
            measured = $"实测 {value}  /  ";
        return source + "  " + measured + (rule.Kind switch
    {
            InspectionRuleKind.NumberRange => $"{rule.Minimum:G} – {rule.Maximum:G}",
            InspectionRuleKind.TextEquals => "= " + rule.Expected,
            InspectionRuleKind.BooleanTrue => "= True",
            InspectionRuleKind.DetectionDecision => "检测判定",
            _ => "匹配状态"
        });
    }
}

using Hangfire;
using Hangfire.Storage;

namespace TopProblem.Api;

public sealed record TopicFollowSchedulerStatus(string State, string? Message = null)
{
    public bool Ready => State == "Ready";
}

public sealed class TopicFollowScheduler(JobStorage storage, AwsServiceHubRuntime runtime, ILogger<TopicFollowScheduler> logger)
{
    public TopicFollowSchedulerStatus Read()
    {
        try
        {
            var (settings, _) = runtime.GetSnapshot();
            if (!settings.HangfireMasterEnabled || !settings.JobTopicFollowEnabled)
                return new("Disabled", "Lịch theo dõi thương hiệu đang tắt trong Quản trị.");

            using var connection = storage.GetConnection();
            var job = connection.GetRecurringJobs().FirstOrDefault(j => j.Id == TopicFollowJob.RecurringId);
            if (job == null || job.Job == null || !string.IsNullOrEmpty(job.Error))
                return new("ScheduleUnavailable", "Hangfire chưa có lịch theo dõi thương hiệu khả dụng.");

            // Queue consumers can live on other processes and replicas.
            var cutoff = DateTime.UtcNow.AddMinutes(-2);
            var queues = storage.GetMonitoringApi().Servers().Where(s => s.Heartbeat > cutoff)
                .SelectMany(s => s.Queues).ToHashSet(StringComparer.Ordinal);
            return queues.Contains("scheduler") && queues.Contains("default")
                ? new("Ready")
                : new("WorkerOffline", "Chưa thấy worker đang nhận lịch hoặc lượt thu thập.");
        }
        catch (Exception ex)
        {
            logger.LogWarning("Topic follow scheduler status unavailable: {ErrorType}", ex.GetType().Name);
            return new("StatusUnavailable", "Chưa kiểm tra được bộ lập lịch thu thập. Hãy thử tải lại.");
        }
    }

    internal static TopicFollowSchedulerStatus FromLocalJobs(IConfiguration configuration) =>
        configuration.GetValue("Jobs:Enabled", true)
            ? new("Ready")
            : new("Disabled", "Tác vụ nền đang tắt trên máy chủ.");
}

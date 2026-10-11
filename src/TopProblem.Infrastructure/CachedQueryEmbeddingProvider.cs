using Microsoft.Extensions.Caching.Memory;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

/// <summary>Bounded, short-lived cache for query vectors only; never caches evidence or ranked results.</summary>
public sealed class CachedQueryEmbeddingProvider(IEmbeddingProvider inner, IntelligenceOptions options) : IEmbeddingProvider, IDisposable
{
    private readonly MemoryCache cache = new(new MemoryCacheOptions { SizeLimit = 256 });
    // Fixed-size gates avoid retaining a lock for every user query. Same-key misses share one provider call.
    private readonly SemaphoreSlim[] gates = Enumerable.Range(0, 64).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
    public async Task<float[]> EmbedAsync(string text, bool query, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        if (!query) return await inner.EmbedAsync(text, false, token);
        var key = Intelligence.Hash(options.Embedding.Space + "\n" + text);
        if (cache.TryGetValue<float[]>(key, out var hit)){await ProviderCallScope.CacheHitAsync(options.Embedding.Provider,options.Embedding.Model,token);return (float[])hit!.Clone();}
        var gate = gates[Convert.ToByte(key[..2], 16) % gates.Length];
        await gate.WaitAsync(token);
        try
        {
            if (cache.TryGetValue<float[]>(key, out hit)){await ProviderCallScope.CacheHitAsync(options.Embedding.Provider,options.Embedding.Model,token);return (float[])hit!.Clone();}
            var vector = await inner.EmbedAsync(text, true, token);
            token.ThrowIfCancellationRequested();
            cache.Set(key, (float[])vector.Clone(), new MemoryCacheEntryOptions
            { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10) });
            return vector;
        }
        finally { gate.Release(); }
    }
    public void Dispose() { cache.Dispose(); foreach (var gate in gates) gate.Dispose(); }
}

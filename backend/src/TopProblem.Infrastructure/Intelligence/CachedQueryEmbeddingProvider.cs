using Microsoft.Extensions.Caching.Memory;
using TopProblem.Core;

namespace TopProblem.Infrastructure;

/// <summary>Process-wide bounded cache for query vectors so scoped requests share warm embeddings safely.</summary>
public sealed class SharedQueryEmbeddingCache : IDisposable
{
    public readonly MemoryCache Cache = new(new MemoryCacheOptions { SizeLimit = 512 });
    public readonly SemaphoreSlim[] Gates = Enumerable.Range(0, 64).Select(_ => new SemaphoreSlim(1, 1)).ToArray();
    private volatile bool _enabled = true;
    private long _hits;
    private long _misses;

    public bool Enabled { get => _enabled; set => _enabled = value; }
    public long Hits => Interlocked.Read(ref _hits);
    public long Misses => Interlocked.Read(ref _misses);
    public void RecordHit() => Interlocked.Increment(ref _hits);
    public void RecordMiss() => Interlocked.Increment(ref _misses);
    public void Clear() => Cache.Compact(1.0);
    public void Dispose() { Cache.Dispose(); foreach (var gate in Gates) gate.Dispose(); }
}

/// <summary>Bounded, short-lived cache for query vectors only; never caches evidence or ranked results.</summary>
public sealed class CachedQueryEmbeddingProvider : IEmbeddingProvider, IDisposable
{
    private readonly IEmbeddingProvider inner;
    private readonly IntelligenceOptions options;
    private readonly SharedQueryEmbeddingCache store;
    private readonly bool ownsStore;

    public CachedQueryEmbeddingProvider(IEmbeddingProvider inner, IntelligenceOptions options, SharedQueryEmbeddingCache? sharedStore = null)
    {
        this.inner = inner;
        this.options = options;
        if (sharedStore != null)
        {
            store = sharedStore;
            ownsStore = false;
        }
        else
        {
            store = new SharedQueryEmbeddingCache();
            ownsStore = true;
        }
    }

    public async Task<float[]> EmbedAsync(string text, bool query, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        if (!query || !store.Enabled) return await inner.EmbedAsync(text, query, token);
        var key = Intelligence.Hash(options.Embedding.Space + "\n" + text);
        if (store.Cache.TryGetValue<float[]>(key, out var hit))
        {
            store.RecordHit();
            await ProviderCallScope.CacheHitAsync(options.Embedding.Provider, options.Embedding.Model, token);
            return (float[])hit!.Clone();
        }
        var gate = store.Gates[Convert.ToByte(key[..2], 16) % store.Gates.Length];
        await gate.WaitAsync(token);
        try
        {
            if (store.Cache.TryGetValue<float[]>(key, out hit))
            {
                store.RecordHit();
                await ProviderCallScope.CacheHitAsync(options.Embedding.Provider, options.Embedding.Model, token);
                return (float[])hit!.Clone();
            }
            store.RecordMiss();
            var vector = await inner.EmbedAsync(text, true, token);
            token.ThrowIfCancellationRequested();
            store.Cache.Set(key, (float[])vector.Clone(), new MemoryCacheEntryOptions
            { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(10) });
            return vector;
        }
        finally { gate.Release(); }
    }

    public void Dispose()
    {
        if (ownsStore) store.Dispose();
    }
}

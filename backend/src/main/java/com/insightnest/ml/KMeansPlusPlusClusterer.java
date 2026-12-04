package com.insightnest.ml;

import com.insightnest.ml.dto.ClusterExemplarDto;
import com.insightnest.ml.dto.ResearchClusterDto;
import com.insightnest.ml.vector.EmbeddingClient;
import com.insightnest.ml.vector.SemanticVectorStoreService;
import com.insightnest.ml.vector.SemanticVectorStoreService.IndexedVectorEntry;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Spherical K-Means++ Clustering over 256d L2-normalized vectors of open
 * {@code RESEARCH}, {@code FUNDING}, and {@code PROGRAM} catalog items.
 *
 * <p>Uses Arthur-Vassilvitskii D^2 squared-cosine-distance seeding followed by
 * cosine Lloyd iterations over unit-normalized vectors and TF-IDF + latent-concept
 * cluster title synthesis, with an epoch-invalidated thread-safe snapshot cache
 * so {@code GET /api/v1/ml/clusters} responds in &lt; 1ms on warm hits.
 */
@Component
public class KMeansPlusPlusClusterer {

    private static final int MAX_LLOYD_ITERATIONS = 28;
    private static final Set<String> GENERIC_LABEL_STOPWORDS = Set.of(
            "msc", "phd", "master", "masters", "doctoral", "program", "programme", "university",
            "research", "project", "lab", "laboratory", "department", "science", "sciences",
            "engineering", "studies", "international", "global", "advanced", "applied", "general",
            "open", "disclosure", "verified", "basic", "united", "kingdom", "states", "germany"
    );

    private record ClusterCacheSnapshot(
            long indexEpoch,
            int indexedVectorCount,
            ConcurrentHashMap<Integer, List<ResearchClusterDto>> clustersByK
    ) {
    }

    private final SemanticVectorStoreService vectorStore;
    private final Object clusterComputeLock = new Object();
    private volatile ClusterCacheSnapshot clusterCache;

    public KMeansPlusPlusClusterer(SemanticVectorStoreService vectorStore) {
        this.vectorStore = vectorStore;
    }

    public List<ResearchClusterDto> clusterOpportunities(int requestedK) {
        vectorStore.ensureIndexed();
        int safeRequestedK = Math.max(1, Math.min(8, requestedK));
        long epoch = vectorStore.getIndexEpoch();
        int totalVectors = vectorStore.getIndexedVectorCount();

        if (totalVectors > 0) {
            ClusterCacheSnapshot snap = this.clusterCache;
            if (snap != null && snap.indexEpoch() == epoch && snap.indexedVectorCount() == totalVectors) {
                List<ResearchClusterDto> cached = snap.clustersByK().get(safeRequestedK);
                if (cached != null) {
                    return cached;
                }
            }
        }

        synchronized (clusterComputeLock) {
            vectorStore.ensureIndexed();
            long currentEpoch = vectorStore.getIndexEpoch();
            int currentTotal = vectorStore.getIndexedVectorCount();
            if (currentTotal > 0) {
                ClusterCacheSnapshot snap = this.clusterCache;
                if (snap == null || snap.indexEpoch() != currentEpoch || snap.indexedVectorCount() != currentTotal) {
                    snap = new ClusterCacheSnapshot(currentEpoch, currentTotal, new ConcurrentHashMap<>(8));
                    this.clusterCache = snap;
                } else {
                    List<ResearchClusterDto> cached = snap.clustersByK().get(safeRequestedK);
                    if (cached != null) {
                        return cached;
                    }
                }
                List<ResearchClusterDto> computed = List.copyOf(computeClusters(safeRequestedK));
                snap.clustersByK().put(safeRequestedK, computed);
                return computed;
            }
            return computeClusters(safeRequestedK);
        }
    }

    private List<ResearchClusterDto> computeClusters(int requestedK) {
        List<IndexedVectorEntry> pool = vectorStore.entriesForTypes(
                Set.of("RESEARCH", "FUNDING", "PROGRAM"),
                true
        );
        if (pool.isEmpty()) {
            return List.of();
        }

        int k = Math.max(1, Math.min(8, Math.min(requestedK, pool.size())));
        int n = pool.size();
        int dim = EmbeddingClient.DIMENSION;

        float[][] centroids = initializeKMeansPlusPlus(pool, k, new Random(42L + k * 131L));
        int[] assignments = new int[n];
        for (int i = 0; i < n; i++) {
            assignments[i] = -1;
        }

        for (int iter = 0; iter < MAX_LLOYD_ITERATIONS; iter++) {
            boolean changed = false;
            int[] clusterCounts = new int[k];

            // Assignment step using 4-way unrolled unit dot-product cosine (zero Math.sqrt)
            for (int i = 0; i < n; i++) {
                float[] x = pool.get(i).vector();
                int bestCluster = 0;
                double bestSim = -2.0;
                for (int c = 0; c < k; c++) {
                    double sim = SemanticVectorStoreService.unitDotProductCosine(x, centroids[c]);
                    if (sim > bestSim) {
                        bestSim = sim;
                        bestCluster = c;
                    }
                }
                if (assignments[i] != bestCluster) {
                    assignments[i] = bestCluster;
                    changed = true;
                }
                clusterCounts[bestCluster]++;
            }

            // Guard against empty clusters by reassigning farthest outlier
            for (int c = 0; c < k; c++) {
                if (clusterCounts[c] == 0 && n >= k) {
                    int outlierIdx = findFarthestPoint(pool, centroids, assignments);
                    int old = assignments[outlierIdx];
                    if (old >= 0) clusterCounts[old]--;
                    assignments[outlierIdx] = c;
                    clusterCounts[c]++;
                    centroids[c] = pool.get(outlierIdx).vector().clone();
                    changed = true;
                }
            }

            if (!changed && iter > 0) {
                break;
            }

            // Spherical centroid update: sum L2-normalized members and re-normalize
            float[][] nextCentroids = new float[k][dim];
            for (int i = 0; i < n; i++) {
                int c = assignments[i];
                float[] x = pool.get(i).vector();
                float[] dst = nextCentroids[c];
                for (int d = 0; d < dim; d++) {
                    dst[d] += x[d];
                }
            }
            for (int c = 0; c < k; c++) {
                if (clusterCounts[c] > 0) {
                    centroids[c] = EmbeddingClient.l2Normalize(nextCentroids[c]);
                }
            }
        }

        // Pre-extract candidate terms once per entry for global DF & per-cluster TF-IDF contrast
        List<List<String>> termsByIndex = new ArrayList<>(n);
        Map<String, Integer> globalKwDf = new HashMap<>();
        for (int i = 0; i < n; i++) {
            List<String> terms = extractCandidateTerms(pool.get(i));
            termsByIndex.add(terms);
            Set<String> seenInDoc = new HashSet<>();
            for (String kw : terms) {
                String norm = kw.toLowerCase(Locale.ROOT);
                if (seenInDoc.add(norm)) {
                    globalKwDf.merge(norm, 1, Integer::sum);
                }
            }
        }

        record MemberItem(IndexedVectorEntry entry, List<String> terms, double centroidSim) {
        }
        record RawCluster(int origIdx, float[] centroid, List<MemberItem> members) {
        }
        List<RawCluster> rawClusters = new ArrayList<>();
        for (int c = 0; c < k; c++) {
            float[] centroid = centroids[c];
            List<MemberItem> members = new ArrayList<>();
            for (int i = 0; i < n; i++) {
                if (assignments[i] == c) {
                    IndexedVectorEntry e = pool.get(i);
                    double sim = SemanticVectorStoreService.unitDotProductCosine(e.vector(), centroid);
                    members.add(new MemberItem(e, termsByIndex.get(i), sim));
                }
            }
            if (!members.isEmpty()) {
                members.sort(Comparator
                        .comparingDouble(MemberItem::centroidSim).reversed()
                        .thenComparing(m -> m.entry().docKey()));
                rawClusters.add(new RawCluster(c, centroid, members));
            }
        }

        rawClusters.sort(Comparator.comparingInt((RawCluster rc) -> rc.members().size()).reversed());

        Set<String> usedLabels = new HashSet<>();
        List<ResearchClusterDto> result = new ArrayList<>(rawClusters.size());
        for (int idx = 0; idx < rawClusters.size(); idx++) {
            RawCluster rc = rawClusters.get(idx);
            List<List<String>> clusterTermLists = new ArrayList<>(rc.members().size());
            for (MemberItem mi : rc.members()) {
                clusterTermLists.add(mi.terms());
            }
            List<String> topKeywords = rankSalientKeywords(clusterTermLists, rc.centroid(), globalKwDf, n, 5);
            String label = buildClusterLabel(rc.centroid(), topKeywords, usedLabels, idx + 1);
            usedLabels.add(label.toLowerCase(Locale.ROOT));

            String sampleQuery = topKeywords.stream()
                    .limit(2)
                    .reduce((a, b) -> a + " " + b)
                    .orElse(label);

            List<ClusterExemplarDto> exemplars = rc.members().stream()
                    .limit(4)
                    .map(MemberItem::entry)
                    .map(e -> new ClusterExemplarDto(
                            e.entityType(),
                            e.entityId(),
                            e.title(),
                            e.subtitle(),
                            e.route()
                    ))
                    .toList();

            result.add(new ResearchClusterDto(
                    idx,
                    label,
                    topKeywords,
                    rc.members().size(),
                    sampleQuery,
                    exemplars
            ));
        }

        return result;
    }

    /**
     * Arthur-Vassilvitskii K-Means++ D^2 initialization using squared cosine distance.
     */
    private float[][] initializeKMeansPlusPlus(List<IndexedVectorEntry> pool, int k, Random rng) {
        int n = pool.size();
        float[][] centroids = new float[k][];
        boolean[] chosen = new boolean[n];

        int firstIdx = rng.nextInt(n);
        centroids[0] = pool.get(firstIdx).vector().clone();
        chosen[firstIdx] = true;

        double[] minDistSq = new double[n];
        for (int i = 0; i < n; i++) {
            minDistSq[i] = Double.MAX_VALUE;
        }

        for (int c = 1; c < k; c++) {
            double totalWeight = 0.0;
            float[] prevCentroid = centroids[c - 1];
            for (int i = 0; i < n; i++) {
                if (chosen[i]) {
                    minDistSq[i] = 0.0;
                    continue;
                }
                double cos = SemanticVectorStoreService.unitDotProductCosine(pool.get(i).vector(), prevCentroid);
                double cosineDist = Math.max(0.0, 1.0 - cos);
                double d2 = cosineDist * cosineDist;
                if (d2 < minDistSq[i]) {
                    minDistSq[i] = d2;
                }
                totalWeight += minDistSq[i];
            }

            int nextIdx = -1;
            if (totalWeight > 1e-12) {
                double threshold = rng.nextDouble() * totalWeight;
                double cumulative = 0.0;
                for (int i = 0; i < n; i++) {
                    if (chosen[i]) continue;
                    cumulative += minDistSq[i];
                    if (cumulative >= threshold) {
                        nextIdx = i;
                        break;
                    }
                }
            }
            if (nextIdx < 0) {
                for (int i = 0; i < n; i++) {
                    if (!chosen[i]) {
                        nextIdx = i;
                        break;
                    }
                }
            }
            if (nextIdx < 0) {
                nextIdx = c % n;
            }
            chosen[nextIdx] = true;
            centroids[c] = pool.get(nextIdx).vector().clone();
        }
        return centroids;
    }

    private int findFarthestPoint(List<IndexedVectorEntry> pool, float[][] centroids, int[] assignments) {
        int worstIdx = 0;
        double lowestSim = Double.MAX_VALUE;
        for (int i = 0; i < pool.size(); i++) {
            int c = Math.max(0, assignments[i]);
            double sim = SemanticVectorStoreService.unitDotProductCosine(pool.get(i).vector(), centroids[c]);
            if (sim < lowestSim) {
                lowestSim = sim;
                worstIdx = i;
            }
        }
        return worstIdx;
    }

    private List<String> extractCandidateTerms(IndexedVectorEntry entry) {
        List<String> terms = new ArrayList<>();
        if (entry.keywords() != null) {
            for (String kw : entry.keywords()) {
                if (kw == null) continue;
                String clean = kw.trim();
                if (clean.length() >= 3 && clean.length() <= 36
                        && !GENERIC_LABEL_STOPWORDS.contains(clean.toLowerCase(Locale.ROOT))) {
                    terms.add(clean);
                }
            }
        }
        String normTitle = EmbeddingClient.normalize(entry.title());
        if (!normTitle.isEmpty()) {
            for (String tok : normTitle.split(" ")) {
                if (tok.length() >= 4 && !GENERIC_LABEL_STOPWORDS.contains(tok)) {
                    terms.add(capitalizeWord(tok));
                }
            }
        }
        return terms;
    }

    private List<String> rankSalientKeywords(
            List<List<String>> memberTermLists,
            float[] centroid,
            Map<String, Integer> globalDf,
            int totalDocs,
            int limit
    ) {
        Map<String, Integer> tf = new HashMap<>();
        Map<String, String> displayByNorm = new LinkedHashMap<>();
        for (List<String> terms : memberTermLists) {
            for (String term : terms) {
                String norm = term.toLowerCase(Locale.ROOT);
                tf.merge(norm, 1, Integer::sum);
                displayByNorm.putIfAbsent(norm, term);
            }
        }

        record ScoredTerm(String norm, String display, double score) {
        }
        List<ScoredTerm> scored = new ArrayList<>();
        for (Map.Entry<String, Integer> e : tf.entrySet()) {
            int df = globalDf.getOrDefault(e.getKey(), 1);
            double idf = Math.log(1.0 + ((double) totalDocs / df));
            double weight = e.getValue() * idf;
            scored.add(new ScoredTerm(e.getKey(), displayByNorm.get(e.getKey()), weight));
        }
        scored.sort(Comparator.comparingDouble(ScoredTerm::score).reversed());

        LinkedHashSet<String> selected = new LinkedHashSet<>();
        Set<String> seenStems = new HashSet<>();
        for (ScoredTerm st : scored) {
            String stem = EmbeddingClient.lightStem(st.norm());
            if (seenStems.add(stem)) {
                selected.add(st.display());
                if (selected.size() >= limit) break;
            }
        }

        if (selected.size() < 2) {
            for (String concept : vectorStore.getEmbeddingClient().topConceptLabels(centroid, 3)) {
                selected.add(concept);
                if (selected.size() >= limit) break;
            }
        }
        return new ArrayList<>(selected);
    }

    private String buildClusterLabel(
            float[] centroid,
            List<String> topKeywords,
            Set<String> usedLabels,
            int clusterNumber
    ) {
        List<String> concepts = vectorStore.getEmbeddingClient().topConceptLabels(centroid, 3);
        for (String concept : concepts) {
            if (!usedLabels.contains(concept.toLowerCase(Locale.ROOT))) {
                return concept;
            }
        }
        if (topKeywords.size() >= 2) {
            String combined = topKeywords.get(0) + " & " + topKeywords.get(1);
            if (!usedLabels.contains(combined.toLowerCase(Locale.ROOT))) {
                return combined;
            }
        }
        if (!topKeywords.isEmpty()) {
            String single = topKeywords.get(0) + " Research Cluster";
            if (!usedLabels.contains(single.toLowerCase(Locale.ROOT))) {
                return single;
            }
        }
        return "Interdisciplinary Research Theme " + clusterNumber;
    }

    private static String capitalizeWord(String w) {
        if (w == null || w.isEmpty()) return "";
        if (w.equals("ai") || w.equals("ml") || w.equals("nlp") || w.equals("llm") || w.equals("slam") || w.equals("iot")) {
            return w.toUpperCase(Locale.ROOT);
        }
        return Character.toUpperCase(w.charAt(0)) + w.substring(1);
    }
}

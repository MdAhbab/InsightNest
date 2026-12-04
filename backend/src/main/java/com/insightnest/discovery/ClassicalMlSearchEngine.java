package com.insightnest.discovery;

import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Pure-Java classical IR/ML retrieval and ranking engine.
 * Combines text normalization, stop-word removal, Porter-style suffix stemming,
 * unigram + bigram indexing, TF-IDF cosine similarity, Okapi BM25 weighting,
 * and explicit keyword & entity-name priority boosting.
 *
 * <p>Maintains a bounded thread-safe LRU cache (max {@value #MAX_CACHED_CORPORA} snapshots)
 * of pre-built {@code PreparedCorpus} inverted indices so repeated search requests rank in
 * {@code O(|Q| * postings)} without re-normalizing or re-stemming corpus documents.
 *
 * Strictly deterministic: no deep learning, no embeddings, and no external API calls.
 */
@Component
public class ClassicalMlSearchEngine {

    public static final String ENGINE_LABEL = "Classical ML (TF-IDF + BM25 + Keyword Priority)";
    public static final int MAX_CACHED_CORPORA = 8;

    private static final double BM25_K1 = 1.5;
    private static final double BM25_B = 0.75;
    private static final Pattern DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9\\s]+");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");

    private static final String[][] STEP2_RULES = {
            {"ational", "ate"},
            {"tional", "tion"},
            {"ization", "ize"},
            {"isation", "ize"},
            {"ication", "ic"},
            {"ational", "ate"},
            {"fulness", "ful"},
            {"iveness", "ive"},
            {"ousness", "ous"},
            {"bility", "ble"},
            {"ality", "al"},
            {"ivity", "ive"},
            {"ology", "olog"},
            {"ation", "at"},
            {"ator", "at"},
            {"ment", ""},
            {"ness", ""},
            {"ical", "ic"},
            {"ally", "al"},
            {"able", ""},
            {"ible", ""},
            {"ity", ""},
            {"ics", "ic"},
            {"ist", ""},
            {"ive", ""},
            {"ize", ""},
            {"ise", ""},
            {"al", ""},
            {"ly", ""}
    };

    private final Map<CorpusCacheKey, PreparedCorpus> corpusCache = new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<CorpusCacheKey, PreparedCorpus> eldest) {
            return size() > MAX_CACHED_CORPORA;
        }
    };

    private static final Set<String> STOP_WORDS = Set.of(
            "a", "an", "the", "and", "or", "but", "of", "in", "on", "to", "for", "with", "by", "at", "from",
            "is", "are", "was", "were", "be", "been", "being", "that", "this", "these", "those", "as", "it",
            "its", "into", "about", "over", "after", "under", "between", "through", "during", "before",
            "above", "below", "up", "down", "out", "off", "all", "any", "both", "each", "few", "more", "most",
            "other", "some", "such", "no", "nor", "not", "only", "own", "same", "so", "than", "too", "very",
            "can", "will", "just", "should", "now", "we", "our", "us", "you", "your", "they", "their", "he",
            "she", "his", "her", "who", "which", "what", "where", "when", "how", "why", "also", "using",
            "use", "used", "based", "via", "within", "across", "among", "have", "has", "had", "do", "does",
            "did", "if", "then", "because", "while", "per", "etc", "may", "might", "must", "would", "could",
            "study", "paper", "work", "researcher", "approach", "method", "methods", "results", "new"
    );

    private static final Set<String> PROTECTED_TERMS = Set.of(
            "ai", "ml", "dl", "rl", "cv", "se", "cs", "ee", "uk", "us", "eu",
            "mit", "eth", "cmu", "ucl", "nyu", "nlp", "iot", "llm", "llms",
            "gpu", "hci", "chi", "acl", "gis", "rna", "dna", "bio", "med",
            "api", "sql", "fmri", "crispr", "covid", "stem", "phd", "msc"
    );

    public record IndexedDocument(
            String docKey,
            String title,
            List<String> secondaryNames,
            List<String> explicitKeywords,
            String bodyText,
            double priorQuality
    ) {
        public IndexedDocument {
            secondaryNames = secondaryNames == null ? List.of() : secondaryNames;
            explicitKeywords = explicitKeywords == null ? List.of() : explicitKeywords;
            title = title == null ? "" : title;
            bodyText = bodyText == null ? "" : bodyText;
            priorQuality = Math.max(0.0, Math.min(1.0, priorQuality));
        }
    }

    public record ScoredMatch(
            String docKey,
            int score,
            double rawScore,
            double tfidfCosine,
            double bm25Score,
            double keywordBoost,
            boolean exactKeywordMatch,
            List<String> matchedKeywords,
            String matchReason
    ) {}

    /** Lowercases, strips diacritics & punctuation, and collapses spaces. */
    public String normalizeText(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        int len = raw.length();
        boolean asciiOnly = true;
        for (int i = 0; i < len; i++) {
            if (raw.charAt(i) >= 128) {
                asciiOnly = false;
                break;
            }
        }
        if (asciiOnly) {
            StringBuilder sb = new StringBuilder(len);
            boolean pendingSpace = false;
            for (int i = 0; i < len; i++) {
                char c = raw.charAt(i);
                if (c >= 'A' && c <= 'Z') {
                    if (pendingSpace && !sb.isEmpty()) {
                        sb.append(' ');
                    }
                    sb.append((char) (c + 32));
                    pendingSpace = false;
                } else if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
                    if (pendingSpace && !sb.isEmpty()) {
                        sb.append(' ');
                    }
                    sb.append(c);
                    pendingSpace = false;
                } else {
                    pendingSpace = true;
                }
            }
            return sb.toString();
        }
        String decomposed = DIACRITICS.matcher(Normalizer.normalize(raw, Normalizer.Form.NFKD)).replaceAll("");
        String lowered = decomposed.toLowerCase(Locale.ROOT);
        String cleaned = NON_ALNUM.matcher(lowered).replaceAll(" ");
        return WHITESPACE.matcher(cleaned).replaceAll(" ").trim();
    }

    /** Extracts readable normalized non-stopword unigrams for display and matching. */
    public List<String> extractDisplayTokens(String raw) {
        String normalized = normalizeText(raw);
        if (normalized.isEmpty()) {
            return List.of();
        }
        String[] parts = normalized.split(" ");
        List<String> tokens = new ArrayList<>();
        for (String part : parts) {
            if (part.length() < 2) continue;
            if (STOP_WORDS.contains(part)) continue;
            tokens.add(part);
        }
        // If everything was a stopword (e.g. a very short query), keep raw tokens >= 2 chars
        if (tokens.isEmpty()) {
            for (String part : parts) {
                if (part.length() >= 2) {
                    tokens.add(part);
                }
            }
        }
        return tokens;
    }

    /** Extracts unique normalized tokens preserving first-seen order. */
    public List<String> extractUniqueDisplayTokens(String raw) {
        return new ArrayList<>(new LinkedHashSet<>(extractDisplayTokens(raw)));
    }

    /** Lightweight Porter-style suffix stemmer tailored to English academic vocabulary. */
    public String stem(String rawToken) {
        if (rawToken == null) return "";
        String t = rawToken.toLowerCase(Locale.ROOT).trim();
        if (t.length() <= 3 || PROTECTED_TERMS.contains(t)) {
            return t;
        }

        // Step 1a: Plurals
        if (t.endsWith("sses") && t.length() > 5) {
            t = t.substring(0, t.length() - 2);
        } else if (t.endsWith("ies") && t.length() > 4) {
            t = t.substring(0, t.length() - 3) + "y";
        } else if (t.endsWith("s") && !t.endsWith("ss") && !t.endsWith("us") && !t.endsWith("is") && t.length() > 4) {
            t = t.substring(0, t.length() - 1);
        }

        // Step 1b: Past / progressive participles
        if (t.endsWith("eed") && t.length() > 4) {
            t = t.substring(0, t.length() - 1);
        } else if (t.endsWith("ing") && t.length() > 5) {
            String base = t.substring(0, t.length() - 3);
            if (containsVowel(base)) {
                t = undoDoubleConsonant(base);
            }
        } else if (t.endsWith("ed") && t.length() > 4) {
            String base = t.substring(0, t.length() - 2);
            if (containsVowel(base)) {
                t = undoDoubleConsonant(base);
            }
        }

        // Step 2: Common academic derivational suffixes
        for (String[] rule : STEP2_RULES) {
            String suffix = rule[0];
            String repl = rule[1];
            if (t.endsWith(suffix)) {
                String base = t.substring(0, t.length() - suffix.length());
                if (base.length() >= 3 && containsVowel(base)) {
                    t = base + repl;
                    break;
                }
            }
        }

        // Step 3: Trim trailing silent 'e' on longer stems so compute/computing/computational align
        if (t.endsWith("e") && t.length() > 4 && !t.endsWith("ee")) {
            t = t.substring(0, t.length() - 1);
        }
        // Align trailing y -> i for university/universities consistency
        if (t.endsWith("y") && t.length() > 4) {
            t = t.substring(0, t.length() - 1) + "i";
        }
        return t;
    }

    /** Extracts stemmed unigrams + stemmed adjacent bigrams from raw text. */
    public List<String> extractFeatures(String raw) {
        List<String> display = extractDisplayTokens(raw);
        if (display.isEmpty()) {
            return List.of();
        }
        List<String> stems = new ArrayList<>(display.size());
        for (String token : display) {
            stems.add(stem(token));
        }
        List<String> features = new ArrayList<>(stems.size() * 2);
        features.addAll(stems);
        for (int i = 0; i < stems.size() - 1; i++) {
            features.add(stems.get(i) + "_" + stems.get(i + 1));
        }
        return features;
    }

    /** Returns the current number of cached prepared corpus snapshots (bounded by {@link #MAX_CACHED_CORPORA}). */
    public int cachedCorpusCount() {
        synchronized (corpusCache) {
            return corpusCache.size();
        }
    }

    /**
     * Ranks documents against a natural-language query using TF-IDF cosine similarity,
     * Okapi BM25 term weighting, and explicit keyword / entity-name priority boosting.
     */
    public List<ScoredMatch> rank(String query, List<IndexedDocument> corpus) {
        return rank(query, List.of(), corpus, false);
    }

    /**
     * Ranks documents with optional explicit query keywords (e.g., from a user's profile or manuscript keywords).
     * When {@code includeZeroMatches} is true, non-matching documents are still returned with prior-based baseline scores
     * (useful for university recommendation panels where we always want to present the strongest available options).
     */
    public List<ScoredMatch> rank(
            String query,
            List<String> explicitQueryKeywords,
            List<IndexedDocument> corpus,
            boolean includeZeroMatches
    ) {
        if (corpus == null || corpus.isEmpty()) {
            return List.of();
        }

        String normQuery = normalizeText(query);
        List<String> queryUniqueDisplay = extractUniqueDisplayTokens(query);
        List<String> queryFeatures = new ArrayList<>(extractFeatures(query));

        List<String> cleanQueryKeywords = new ArrayList<>();
        Set<String> cleanQueryKeywordSet = new HashSet<>();
        if (explicitQueryKeywords != null) {
            for (String kw : explicitQueryKeywords) {
                String nkw = normalizeText(kw);
                if (!nkw.isEmpty()) {
                    cleanQueryKeywords.add(nkw);
                    cleanQueryKeywordSet.add(nkw);
                    queryFeatures.addAll(extractFeatures(nkw));
                }
            }
        }

        boolean emptyQuery = normQuery.isEmpty() && cleanQueryKeywords.isEmpty();
        if (emptyQuery) {
            List<ScoredMatch> browseMatches = new ArrayList<>(corpus.size());
            for (IndexedDocument doc : corpus) {
                int score = (int) Math.round(52 + 40 * doc.priorQuality());
                browseMatches.add(new ScoredMatch(
                        doc.docKey(),
                        clampScore(score),
                        doc.priorQuality(),
                        0.0,
                        0.0,
                        0.0,
                        false,
                        doc.explicitKeywords().stream().limit(3).toList(),
                        "Featured catalog match ranked by activity and institutional strength"
                ));
            }
            browseMatches.sort(Comparator.comparingDouble(ScoredMatch::rawScore).reversed());
            return browseMatches;
        }

        PreparedCorpus preparedCorpus = getOrBuildPreparedCorpus(corpus);
        List<PreparedDoc> preparedDocs = preparedCorpus.docs();
        Map<String, Integer> df = preparedCorpus.df();
        int nDocs = preparedDocs.size();

        // Compute query TF-IDF vector
        Map<String, Integer> qTf = new HashMap<>();
        for (String feat : queryFeatures) {
            qTf.merge(feat, 1, Integer::sum);
        }
        Map<String, Double> qVec = new HashMap<>(Math.max(8, qTf.size() * 2));
        double qNormSq = 0.0;
        for (Map.Entry<String, Integer> entry : qTf.entrySet()) {
            String term = entry.getKey();
            double idf = computeIdf(nDocs, df.getOrDefault(term, 0));
            double weight = (1.0 + Math.log(entry.getValue())) * idf * (term.contains("_") ? 1.25 : 1.0);
            qVec.put(term, weight);
            qNormSq += weight * weight;
        }
        double qNorm = Math.sqrt(qNormSq);

        // Accumulate TF-IDF dot products & BM25 scores strictly over matching inverted posting lists O(|Q| * postings)
        double[] dots = new double[nDocs];
        double[] bm25s = new double[nDocs];
        Map<String, List<Posting>> invertedIndex = preparedCorpus.invertedIndex();
        for (Map.Entry<String, Double> qEntry : qVec.entrySet()) {
            List<Posting> postings = invertedIndex.get(qEntry.getKey());
            if (postings == null) {
                continue;
            }
            double qWeight = qEntry.getValue();
            for (int pIdx = 0, pSize = postings.size(); pIdx < pSize; pIdx++) {
                Posting posting = postings.get(pIdx);
                dots[posting.docIndex] += qWeight * posting.dWeight;
                bm25s[posting.docIndex] += posting.bm25TermScore;
            }
        }

        Set<String> queryUniqueDisplaySet = new HashSet<>(queryUniqueDisplay);
        List<String> queryDisplayStems = new ArrayList<>(queryUniqueDisplay.size());
        Set<String> queryStems = new LinkedHashSet<>();
        for (String tok : queryUniqueDisplay) {
            String st = stem(tok);
            queryDisplayStems.add(st);
            queryStems.add(st);
        }
        List<List<TokenStemPair>> queryKwTokens = new ArrayList<>(cleanQueryKeywords.size());
        for (String kw : cleanQueryKeywords) {
            List<String> toks = extractUniqueDisplayTokens(kw);
            List<TokenStemPair> pairs = new ArrayList<>(toks.size());
            for (String tok : toks) {
                String st = stem(tok);
                queryStems.add(st);
                pairs.add(new TokenStemPair(tok, st));
            }
            queryKwTokens.add(pairs);
        }

        List<ScoredMatch> scored = new ArrayList<>(Math.min(nDocs, 128));
        for (int docIdx = 0; docIdx < nDocs; docIdx++) {
            PreparedDoc pd = preparedDocs.get(docIdx);

            // 1. TF-IDF Cosine Similarity from inverted-index dot product & precomputed dNorm
            double dot = dots[docIdx];
            double cosine = (qNorm > 0.0 && pd.dNorm > 0.0 && dot > 0.0) ? (dot / (qNorm * pd.dNorm)) : 0.0;

            // 2. Okapi BM25 Score from inverted-index postings
            double bm25 = bm25s[docIdx];
            double bm25Sat = bm25 > 0.0 ? (bm25 / (bm25 + 2.2)) : 0.0;

            // 3. Explicit Keyword & Entity-Name Priority Boost
            KeywordPriorityResult kwResult = evaluateKeywordPriority(
                    normQuery, queryUniqueDisplaySet, queryStems, cleanQueryKeywordSet, pd
            );

            boolean hasAnySignal = cosine > 0.0 || bm25 > 0.0 || kwResult.boost > 0.0;
            if (!hasAnySignal && !includeZeroMatches) {
                continue;
            }

            double rawScore;
            int finalScore;
            if (!hasAnySignal) {
                rawScore = 0.05 * pd.doc.priorQuality();
                finalScore = clampScore((int) Math.round(32 + 22 * pd.doc.priorQuality()));
            } else {
                rawScore = (0.85 * cosine)
                        + (0.95 * bm25Sat)
                        + kwResult.boost
                        + (0.08 * pd.doc.priorQuality());
                // Strictly monotonic calibration into 1..100
                double calibrated = 100.0 * (1.0 - Math.exp(-0.92 * rawScore));
                finalScore = clampScore((int) Math.round(calibrated));
            }

            List<String> matchedKeywords = collectMatchedKeywords(
                    queryUniqueDisplay, queryDisplayStems, queryKwTokens, pd, kwResult.priorityHits
            );
            String reason = buildMatchReason(kwResult, cosine, bm25, matchedKeywords, hasAnySignal);

            scored.add(new ScoredMatch(
                    pd.doc.docKey(),
                    finalScore,
                    rawScore,
                    round3(cosine),
                    round3(bm25),
                    round3(kwResult.boost),
                    kwResult.exactMatch,
                    matchedKeywords,
                    reason
            ));
        }

        scored.sort(Comparator
                .comparingDouble(ScoredMatch::rawScore).reversed()
                .thenComparing(ScoredMatch::exactKeywordMatch, Comparator.reverseOrder())
                .thenComparing(ScoredMatch::docKey));
        return scored;
    }

    /** Extracts top salient keywords from arbitrary academic text using local TF scoring. */
    public List<String> extractTopKeywords(String text, int maxKeywords) {
        List<String> tokens = extractDisplayTokens(text);
        if (tokens.isEmpty()) {
            return List.of();
        }
        Map<String, Integer> freq = new LinkedHashMap<>();
        Map<String, String> representative = new HashMap<>();
        for (String tok : tokens) {
            if (tok.length() < 3 && !PROTECTED_TERMS.contains(tok)) continue;
            String st = stem(tok);
            freq.merge(st, 1, Integer::sum);
            representative.putIfAbsent(st, tok);
        }
        return freq.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(maxKeywords)
                .map(e -> representative.getOrDefault(e.getKey(), e.getKey()))
                .toList();
    }

    private PreparedCorpus getOrBuildPreparedCorpus(List<IndexedDocument> corpus) {
        CorpusCacheKey key = computeCorpusCacheKey(corpus);
        synchronized (corpusCache) {
            PreparedCorpus cached = corpusCache.get(key);
            if (cached != null) {
                return cached;
            }
        }
        PreparedCorpus built = buildPreparedCorpus(corpus);
        synchronized (corpusCache) {
            PreparedCorpus existing = corpusCache.get(key);
            if (existing != null) {
                return existing;
            }
            corpusCache.put(key, built);
            return built;
        }
    }

    private CorpusCacheKey computeCorpusCacheKey(List<IndexedDocument> corpus) {
        long h1 = 0xcbf29ce484222325L;
        long h2 = 0x9e3779b97f4a7c15L;
        for (int idx = 0, n = corpus.size(); idx < n; idx++) {
            IndexedDocument doc = corpus.get(idx);
            String key = doc.docKey() == null ? "" : doc.docKey();
            String title = doc.title();
            String body = doc.bodyText();
            long priorBits = Double.doubleToRawLongBits(doc.priorQuality());

            h1 = (h1 ^ key.hashCode()) * 0x100000001b3L;
            h1 = (h1 ^ key.length()) * 0x100000001b3L;
            h1 = (h1 ^ title.hashCode()) * 0x100000001b3L;
            h1 = (h1 ^ body.hashCode()) * 0x100000001b3L;
            h1 = (h1 ^ priorBits) * 0x100000001b3L;

            h2 = Long.rotateLeft(h2 ^ (((long) title.length() << 32) | (body.length() & 0xffffffffL)), 27) * 0x94d049bb133111ebL;
            h2 = Long.rotateLeft(h2 ^ key.hashCode(), 19) * 0xbf58476d1ce4e5b9L;

            List<String> sec = doc.secondaryNames();
            h1 = (h1 ^ sec.size()) * 0x100000001b3L;
            for (int i = 0, sLen = sec.size(); i < sLen; i++) {
                String s = sec.get(i);
                if (s != null) {
                    h1 = (h1 ^ s.hashCode()) * 0x100000001b3L;
                    h2 = Long.rotateLeft(h2 ^ s.length(), 13) * 0x94d049bb133111ebL;
                }
            }

            List<String> kws = doc.explicitKeywords();
            h1 = (h1 ^ kws.size()) * 0x100000001b3L;
            for (int i = 0, kLen = kws.size(); i < kLen; i++) {
                String kw = kws.get(i);
                if (kw != null) {
                    h1 = (h1 ^ kw.hashCode()) * 0x100000001b3L;
                    h2 = Long.rotateLeft(h2 ^ kw.hashCode(), 17) * 0xbf58476d1ce4e5b9L;
                }
            }
        }
        return new CorpusCacheKey(corpus.size(), h1, h2);
    }

    private PreparedCorpus buildPreparedCorpus(List<IndexedDocument> corpus) {
        int nDocs = corpus.size();
        Map<String, Integer> df = new HashMap<>(Math.max(64, nDocs * 8));
        List<RawDocFeatures> rawDocs = new ArrayList<>(nDocs);
        double totalDocLength = 0.0;

        for (int i = 0; i < nDocs; i++) {
            RawDocFeatures raw = prepareRawDocFeatures(corpus.get(i));
            rawDocs.add(raw);
            totalDocLength += raw.length;
            for (String term : raw.termWeights.keySet()) {
                df.merge(term, 1, Integer::sum);
            }
        }
        double avgDl = Math.max(1.0, totalDocLength / nDocs);

        List<PreparedDoc> preparedDocs = new ArrayList<>(nDocs);
        Map<String, Double> docNorms = new HashMap<>(Math.max(16, nDocs * 2));
        Map<String, List<Posting>> invertedIndex = new HashMap<>(Math.max(64, df.size() * 2));

        for (int docIdx = 0; docIdx < nDocs; docIdx++) {
            RawDocFeatures raw = rawDocs.get(docIdx);
            double dNormSq = 0.0;
            double bm25DenomBase = BM25_K1 * (1.0 - BM25_B + BM25_B * (raw.length / avgDl));

            for (Map.Entry<String, Double> entry : raw.termWeights.entrySet()) {
                String term = entry.getKey();
                double tf = entry.getValue();
                double idf = computeIdf(nDocs, df.getOrDefault(term, 0));
                double dWeight = (1.0 + Math.log(tf)) * idf * (term.indexOf('_') >= 0 ? 1.2 : 1.0);
                dNormSq += dWeight * dWeight;

                double bm25TermScore = idf * ((tf * (BM25_K1 + 1.0)) / (tf + bm25DenomBase));
                invertedIndex.computeIfAbsent(term, k -> new ArrayList<>())
                        .add(new Posting(docIdx, dWeight, bm25TermScore));
            }

            double dNorm = Math.sqrt(dNormSq);
            PreparedDoc pd = new PreparedDoc(
                    raw.doc,
                    raw.termWeights,
                    raw.length,
                    dNorm,
                    raw.normTitle,
                    raw.normSecondary,
                    raw.normToOriginalKeyword,
                    raw.preparedKeywords,
                    raw.titleAndKeywordStems
            );
            preparedDocs.add(pd);
            docNorms.put(raw.doc.docKey(), dNorm);
        }

        return new PreparedCorpus(
                List.copyOf(preparedDocs),
                Collections.unmodifiableMap(df),
                avgDl,
                Collections.unmodifiableMap(docNorms),
                invertedIndex
        );
    }

    private RawDocFeatures prepareRawDocFeatures(IndexedDocument doc) {
        Map<String, Double> weights = new HashMap<>();
        addWeightedFeatures(weights, doc.title(), 3.0);
        for (String sec : doc.secondaryNames()) {
            addWeightedFeatures(weights, sec, 2.0);
        }
        for (String kw : doc.explicitKeywords()) {
            addWeightedFeatures(weights, kw, 2.5);
        }
        addWeightedFeatures(weights, doc.bodyText(), 1.0);

        double length = 0.0;
        for (double w : weights.values()) {
            length += w;
        }

        String normTitle = normalizeText(doc.title());
        List<String> normSecondary = new ArrayList<>();
        for (String sec : doc.secondaryNames()) {
            String n = normalizeText(sec);
            if (!n.isEmpty()) normSecondary.add(n);
        }

        Map<String, String> normToOriginalKeyword = new LinkedHashMap<>();
        for (String kw : doc.explicitKeywords()) {
            if (kw == null || kw.isBlank()) continue;
            String n = normalizeText(kw);
            if (!n.isEmpty()) {
                normToOriginalKeyword.putIfAbsent(n, kw.trim());
            }
        }

        Set<String> titleAndKeywordStems = new HashSet<>();
        for (String tok : extractDisplayTokens(doc.title())) {
            titleAndKeywordStems.add(stem(tok));
        }
        for (String sec : normSecondary) {
            for (String tok : extractDisplayTokens(sec)) {
                titleAndKeywordStems.add(stem(tok));
            }
        }

        List<PreparedKeyword> preparedKeywords = new ArrayList<>(normToOriginalKeyword.size());
        for (Map.Entry<String, String> entry : normToOriginalKeyword.entrySet()) {
            String nkw = entry.getKey();
            List<String> uniqueTokens = extractUniqueDisplayTokens(nkw);
            List<String> tokenStems = new ArrayList<>(uniqueTokens.size());
            for (String tok : uniqueTokens) {
                String st = stem(tok);
                tokenStems.add(st);
                titleAndKeywordStems.add(st);
            }
            preparedKeywords.add(new PreparedKeyword(nkw, entry.getValue(), uniqueTokens, tokenStems));
        }

        return new RawDocFeatures(
                doc,
                weights,
                Math.max(1.0, length),
                normTitle,
                normSecondary,
                normToOriginalKeyword,
                preparedKeywords,
                titleAndKeywordStems
        );
    }

    private void addWeightedFeatures(Map<String, Double> target, String text, double fieldWeight) {
        if (text == null || text.isBlank()) return;
        for (String feat : extractFeatures(text)) {
            target.merge(feat, fieldWeight, Double::sum);
        }
    }

    private double computeIdf(int nDocs, int docFreq) {
        return Math.log(((nDocs - docFreq + 0.5) / (docFreq + 0.5)) + 1.0);
    }

    private KeywordPriorityResult evaluateKeywordPriority(
            String normQuery,
            Set<String> queryUniqueDisplaySet,
            Set<String> queryStems,
            Set<String> cleanQueryKeywordSet,
            PreparedDoc pd
    ) {
        double boost = 0.0;
        boolean exactMatch = false;
        String headline = null;
        List<String> priorityHits = null;

        if (!normQuery.isEmpty() && !pd.normTitle.isEmpty()) {
            if (pd.normTitle.equals(normQuery)) {
                boost += 4.2;
                exactMatch = true;
                headline = "Exact title/entity match";
                priorityHits = addHit(priorityHits, pd.doc.title());
            } else if (pd.normTitle.startsWith(normQuery + " ") || pd.normTitle.startsWith(normQuery)) {
                boost += 2.8;
                exactMatch = true;
                headline = "Prefix entity-name match";
                priorityHits = addHit(priorityHits, pd.doc.title());
            } else if (normQuery.length() >= 3 && containsWordOrPhrase(pd.normTitle, normQuery)) {
                boost += 2.3;
                exactMatch = true;
                headline = "Exact entity phrase match";
                priorityHits = addHit(priorityHits, normQuery);
            } else if (pd.normTitle.length() >= 3 && normQuery.contains(pd.normTitle)) {
                boost += 2.1;
                exactMatch = true;
                headline = "Query names this entity directly";
                priorityHits = addHit(priorityHits, pd.doc.title());
            }
        }

        // Check secondary entity names (short name, lab, institution, city, country, department)
        if (!normQuery.isEmpty()) {
            for (int i = 0, sLen = pd.normSecondary.size(); i < sLen; i++) {
                String sec = pd.normSecondary.get(i);
                if (sec.isEmpty()) continue;
                if (sec.equals(normQuery)) {
                    boost += 3.2;
                    exactMatch = true;
                    if (headline == null) headline = "Exact affiliation/short-name match";
                    priorityHits = addHit(priorityHits, sec);
                    break;
                } else if (normQuery.length() >= 3 && (sec.startsWith(normQuery) || containsWordOrPhrase(sec, normQuery))) {
                    boost += 1.9;
                    exactMatch = true;
                    if (headline == null) headline = "Direct affiliation/entity match";
                    priorityHits = addHit(priorityHits, sec);
                    break;
                } else if (sec.length() >= 3 && containsWordOrPhrase(normQuery, sec)) {
                    boost += 1.4;
                    exactMatch = true;
                    if (headline == null) headline = "Affiliation keyword match";
                    priorityHits = addHit(priorityHits, sec);
                    break;
                }
            }
        }

        // Check explicit document keywords / tags using pre-tokenized & pre-stemmed PreparedKeyword entries
        double explicitKwBoost = 0.0;
        for (int kIdx = 0, kSize = pd.preparedKeywords.size(); kIdx < kSize; kIdx++) {
            PreparedKeyword pk = pd.preparedKeywords.get(kIdx);
            String nkw = pk.normKeyword;
            String orig = pk.originalKeyword;
            if (!normQuery.isEmpty() && nkw.equals(normQuery)) {
                explicitKwBoost += 2.0;
                exactMatch = true;
                priorityHits = addHit(priorityHits, orig);
            } else if (!normQuery.isEmpty() && nkw.length() >= 3 && containsWordOrPhrase(normQuery, nkw)) {
                explicitKwBoost += 1.15;
                exactMatch = true;
                priorityHits = addHit(priorityHits, orig);
            } else if (cleanQueryKeywordSet.contains(nkw)) {
                explicitKwBoost += 1.15;
                exactMatch = true;
                priorityHits = addHit(priorityHits, orig);
            } else {
                boolean tokenExact = false;
                List<String> kwTokens = pk.uniqueTokens;
                List<String> kwStems = pk.tokenStems;
                for (int tIdx = 0, tSize = kwTokens.size(); tIdx < tSize; tIdx++) {
                    if (queryUniqueDisplaySet.contains(kwTokens.get(tIdx)) || queryStems.contains(kwStems.get(tIdx))) {
                        tokenExact = true;
                        break;
                    }
                }
                if (tokenExact) {
                    explicitKwBoost += 0.55;
                    priorityHits = addHit(priorityHits, orig);
                    if (queryUniqueDisplaySet.contains(nkw)) {
                        exactMatch = true;
                    }
                }
            }
        }
        boost += Math.min(2.6, explicitKwBoost);

        // Multi-token coverage boost when all query tokens appear in title/secondary/keywords
        if (!queryStems.isEmpty()) {
            int matchedInCore = 0;
            for (String qs : queryStems) {
                if (pd.titleAndKeywordStems.contains(qs)) {
                    matchedInCore++;
                }
            }
            double coverage = (double) matchedInCore / queryStems.size();
            if (matchedInCore > 0) {
                boost += 0.75 * coverage;
                if (coverage >= 1.0 && queryStems.size() >= 2) {
                    boost += 0.55;
                    exactMatch = true;
                    if (headline == null) headline = "All query keywords matched";
                }
            }
        }

        if (headline == null && priorityHits != null && !priorityHits.isEmpty()) {
            headline = "Explicit keyword priority match";
        }
        return new KeywordPriorityResult(boost, exactMatch, headline, priorityHits == null ? List.of() : priorityHits);
    }

    private static List<String> addHit(List<String> hits, String item) {
        List<String> target = hits != null ? hits : new ArrayList<>(4);
        target.add(item);
        return target;
    }

    private List<String> collectMatchedKeywords(
            List<String> queryUniqueDisplay,
            List<String> queryDisplayStems,
            List<List<TokenStemPair>> queryKwTokens,
            PreparedDoc pd,
            List<String> priorityHits
    ) {
        LinkedHashSet<String> matched = new LinkedHashSet<>();
        for (String hit : priorityHits) {
            if (hit != null && !hit.isBlank() && hit.length() <= 42) {
                matched.add(hit);
            }
            if (matched.size() >= 6) break;
        }
        if (matched.size() < 6) {
            for (int i = 0, size = queryUniqueDisplay.size(); i < size; i++) {
                if (pd.termWeights.containsKey(queryDisplayStems.get(i))) {
                    matched.add(queryUniqueDisplay.get(i));
                }
                if (matched.size() >= 6) break;
            }
        }
        if (matched.size() < 6) {
            for (int i = 0, kwSize = queryKwTokens.size(); i < kwSize; i++) {
                List<TokenStemPair> pairs = queryKwTokens.get(i);
                for (int j = 0, pSize = pairs.size(); j < pSize; j++) {
                    TokenStemPair pair = pairs.get(j);
                    if (pd.termWeights.containsKey(pair.stem)) {
                        matched.add(pair.token);
                        if (matched.size() >= 6) break;
                    }
                }
                if (matched.size() >= 6) break;
            }
        }
        return new ArrayList<>(matched);
    }

    private String buildMatchReason(
            KeywordPriorityResult kwResult,
            double cosine,
            double bm25,
            List<String> matchedKeywords,
            boolean hasAnySignal
    ) {
        if (!hasAnySignal) {
            return "Institutional catalog match (no direct profile overlap yet)";
        }
        String kwPreview = switch (matchedKeywords.size()) {
            case 0 -> "";
            case 1 -> " (" + matchedKeywords.get(0) + ")";
            case 2 -> " (" + matchedKeywords.get(0) + ", " + matchedKeywords.get(1) + ")";
            default -> " (" + matchedKeywords.get(0) + ", " + matchedKeywords.get(1) + ", " + matchedKeywords.get(2) + ")";
        };
        if (kwResult.headline != null) {
            return kwResult.headline + kwPreview + " · TF-IDF + BM25 verified";
        }
        if (cosine >= 0.25 && bm25 > 0.5) {
            return "Strong TF-IDF cosine & BM25 topical alignment" + kwPreview;
        }
        return "TF-IDF & BM25 lexical overlap" + kwPreview;
    }

    private boolean containsWordOrPhrase(String haystack, String needle) {
        int hLen = haystack.length();
        int nLen = needle.length();
        if (nLen == 0 || nLen > hLen) {
            return false;
        }
        if (haystack.equals(needle)) {
            return true;
        }
        if (nLen >= 4) {
            return haystack.contains(needle);
        }
        int idx = haystack.indexOf(needle);
        while (idx >= 0) {
            boolean leftBoundary = (idx == 0) || haystack.charAt(idx - 1) == ' ';
            int end = idx + nLen;
            boolean rightBoundary = (end == hLen) || haystack.charAt(end) == ' ';
            if (leftBoundary && rightBoundary) {
                return true;
            }
            idx = haystack.indexOf(needle, idx + 1);
        }
        return false;
    }

    private boolean containsVowel(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u' || c == 'y') {
                return true;
            }
        }
        return false;
    }

    private String undoDoubleConsonant(String base) {
        int len = base.length();
        if (len >= 4) {
            char last = base.charAt(len - 1);
            char prev = base.charAt(len - 2);
            if (last == prev && last != 'l' && last != 's' && last != 'z') {
                return base.substring(0, len - 1);
            }
        }
        return base;
    }

    private int clampScore(int value) {
        return Math.max(1, Math.min(100, value));
    }

    private double round3(double v) {
        return Math.round(v * 1000.0) / 1000.0;
    }

    private record CorpusCacheKey(int size, long hashLo, long hashHi) {}

    private record Posting(int docIndex, double dWeight, double bm25TermScore) {}

    private record PreparedKeyword(
            String normKeyword,
            String originalKeyword,
            List<String> uniqueTokens,
            List<String> tokenStems
    ) {}

    private record TokenStemPair(String token, String stem) {}

    private record RawDocFeatures(
            IndexedDocument doc,
            Map<String, Double> termWeights,
            double length,
            String normTitle,
            List<String> normSecondary,
            Map<String, String> normToOriginalKeyword,
            List<PreparedKeyword> preparedKeywords,
            Set<String> titleAndKeywordStems
    ) {}

    private record PreparedDoc(
            IndexedDocument doc,
            Map<String, Double> termWeights,
            double length,
            double dNorm,
            String normTitle,
            List<String> normSecondary,
            Map<String, String> normToOriginalKeyword,
            List<PreparedKeyword> preparedKeywords,
            Set<String> titleAndKeywordStems
    ) {}

    private record PreparedCorpus(
            List<PreparedDoc> docs,
            Map<String, Integer> df,
            double avgDl,
            Map<String, Double> docNorms,
            Map<String, List<Posting>> invertedIndex
    ) {}

    private record KeywordPriorityResult(
            double boost,
            boolean exactMatch,
            String headline,
            List<String> priorityHits
    ) {}
}

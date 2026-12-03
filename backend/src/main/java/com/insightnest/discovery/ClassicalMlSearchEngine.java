package com.insightnest.discovery;

import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.ArrayList;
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
 * Strictly deterministic: no deep learning, no embeddings, and no external API calls.
 */
@Component
public class ClassicalMlSearchEngine {

    public static final String ENGINE_LABEL = "Classical ML (TF-IDF + BM25 + Keyword Priority)";

    private static final double BM25_K1 = 1.5;
    private static final double BM25_B = 0.75;
    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9\\s]+");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");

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
        String decomposed = Normalizer.normalize(raw, Normalizer.Form.NFKD)
                .replaceAll("\\p{M}+", "");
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
        String[][] rules = {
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
        for (String[] rule : rules) {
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
        List<String> queryDisplayTokens = extractDisplayTokens(query);
        List<String> queryUniqueDisplay = extractUniqueDisplayTokens(query);
        List<String> queryFeatures = new ArrayList<>(extractFeatures(query));

        List<String> cleanQueryKeywords = new ArrayList<>();
        if (explicitQueryKeywords != null) {
            for (String kw : explicitQueryKeywords) {
                String nkw = normalizeText(kw);
                if (!nkw.isEmpty()) {
                    cleanQueryKeywords.add(nkw);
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

        int nDocs = corpus.size();
        Map<String, Integer> df = new HashMap<>();
        List<PreparedDoc> preparedDocs = new ArrayList<>(nDocs);
        double totalDocLength = 0.0;

        for (IndexedDocument doc : corpus) {
            PreparedDoc pd = prepareDocument(doc);
            preparedDocs.add(pd);
            totalDocLength += pd.length;
            for (String term : pd.termWeights.keySet()) {
                df.merge(term, 1, Integer::sum);
            }
        }
        double avgDl = Math.max(1.0, totalDocLength / nDocs);

        // Compute query TF-IDF vector
        Map<String, Integer> qTf = new HashMap<>();
        for (String feat : queryFeatures) {
            qTf.merge(feat, 1, Integer::sum);
        }
        Map<String, Double> qVec = new HashMap<>();
        double qNormSq = 0.0;
        for (Map.Entry<String, Integer> entry : qTf.entrySet()) {
            String term = entry.getKey();
            double idf = computeIdf(nDocs, df.getOrDefault(term, 0));
            double weight = (1.0 + Math.log(entry.getValue())) * idf * (term.contains("_") ? 1.25 : 1.0);
            qVec.put(term, weight);
            qNormSq += weight * weight;
        }
        double qNorm = Math.sqrt(qNormSq);

        Set<String> queryStems = new LinkedHashSet<>();
        for (String tok : queryUniqueDisplay) {
            queryStems.add(stem(tok));
        }
        for (String kw : cleanQueryKeywords) {
            for (String tok : extractUniqueDisplayTokens(kw)) {
                queryStems.add(stem(tok));
            }
        }

        List<ScoredMatch> scored = new ArrayList<>(nDocs);
        for (PreparedDoc pd : preparedDocs) {
            // 1. TF-IDF Cosine Similarity
            double dot = 0.0;
            double dNormSq = 0.0;
            for (Map.Entry<String, Double> entry : pd.termWeights.entrySet()) {
                String term = entry.getKey();
                double idf = computeIdf(nDocs, df.getOrDefault(term, 0));
                double dWeight = (1.0 + Math.log(entry.getValue())) * idf * (term.contains("_") ? 1.2 : 1.0);
                dNormSq += dWeight * dWeight;
                Double qWeight = qVec.get(term);
                if (qWeight != null) {
                    dot += qWeight * dWeight;
                }
            }
            double cosine = (qNorm > 0.0 && dNormSq > 0.0) ? (dot / (qNorm * Math.sqrt(dNormSq))) : 0.0;

            // 2. Okapi BM25 Score
            double bm25 = 0.0;
            for (String qTerm : qTf.keySet()) {
                Double tf = pd.termWeights.get(qTerm);
                if (tf == null || tf <= 0.0) continue;
                double idf = computeIdf(nDocs, df.getOrDefault(qTerm, 0));
                double denom = tf + BM25_K1 * (1.0 - BM25_B + BM25_B * (pd.length / avgDl));
                bm25 += idf * ((tf * (BM25_K1 + 1.0)) / denom);
            }
            double bm25Sat = bm25 / (bm25 + 2.2);

            // 3. Explicit Keyword & Entity-Name Priority Boost
            KeywordPriorityResult kwResult = evaluateKeywordPriority(
                    normQuery, queryUniqueDisplay, queryStems, cleanQueryKeywords, pd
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
                    queryUniqueDisplay, queryStems, cleanQueryKeywords, pd, kwResult.priorityHits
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

    private PreparedDoc prepareDocument(IndexedDocument doc) {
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
        for (String nkw : normToOriginalKeyword.keySet()) {
            for (String tok : extractDisplayTokens(nkw)) {
                titleAndKeywordStems.add(stem(tok));
            }
        }

        return new PreparedDoc(
                doc,
                weights,
                Math.max(1.0, length),
                normTitle,
                normSecondary,
                normToOriginalKeyword,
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
            List<String> queryUniqueDisplay,
            Set<String> queryStems,
            List<String> cleanQueryKeywords,
            PreparedDoc pd
    ) {
        double boost = 0.0;
        boolean exactMatch = false;
        String headline = null;
        List<String> priorityHits = new ArrayList<>();

        if (!normQuery.isEmpty() && !pd.normTitle.isEmpty()) {
            if (pd.normTitle.equals(normQuery)) {
                boost += 4.2;
                exactMatch = true;
                headline = "Exact title/entity match";
                priorityHits.add(pd.doc.title());
            } else if (pd.normTitle.startsWith(normQuery + " ") || pd.normTitle.startsWith(normQuery)) {
                boost += 2.8;
                exactMatch = true;
                headline = "Prefix entity-name match";
                priorityHits.add(pd.doc.title());
            } else if (normQuery.length() >= 3 && containsWordOrPhrase(pd.normTitle, normQuery)) {
                boost += 2.3;
                exactMatch = true;
                headline = "Exact entity phrase match";
                priorityHits.add(normQuery);
            } else if (pd.normTitle.length() >= 3 && normQuery.contains(pd.normTitle)) {
                boost += 2.1;
                exactMatch = true;
                headline = "Query names this entity directly";
                priorityHits.add(pd.doc.title());
            }
        }

        // Check secondary entity names (short name, lab, institution, city, country, department)
        for (String sec : pd.normSecondary) {
            if (normQuery.isEmpty() || sec.isEmpty()) continue;
            if (sec.equals(normQuery)) {
                boost += 3.2;
                exactMatch = true;
                if (headline == null) headline = "Exact affiliation/short-name match";
                priorityHits.add(sec);
                break;
            } else if (normQuery.length() >= 3 && (sec.startsWith(normQuery) || containsWordOrPhrase(sec, normQuery))) {
                boost += 1.9;
                exactMatch = true;
                if (headline == null) headline = "Direct affiliation/entity match";
                priorityHits.add(sec);
                break;
            } else if (sec.length() >= 3 && containsWordOrPhrase(normQuery, sec)) {
                boost += 1.4;
                exactMatch = true;
                if (headline == null) headline = "Affiliation keyword match";
                priorityHits.add(sec);
                break;
            }
        }

        // Check explicit document keywords / tags
        double explicitKwBoost = 0.0;
        for (Map.Entry<String, String> entry : pd.normToOriginalKeyword.entrySet()) {
            String nkw = entry.getKey();
            String orig = entry.getValue();
            if (!normQuery.isEmpty() && nkw.equals(normQuery)) {
                explicitKwBoost += 2.0;
                exactMatch = true;
                priorityHits.add(orig);
            } else if (!normQuery.isEmpty() && nkw.length() >= 3 && containsWordOrPhrase(normQuery, nkw)) {
                explicitKwBoost += 1.15;
                exactMatch = true;
                priorityHits.add(orig);
            } else if (cleanQueryKeywords.contains(nkw)) {
                explicitKwBoost += 1.15;
                exactMatch = true;
                priorityHits.add(orig);
            } else {
                // Token-level explicit keyword overlap
                List<String> kwTokens = extractUniqueDisplayTokens(nkw);
                boolean tokenExact = false;
                for (String kwTok : kwTokens) {
                    if (queryUniqueDisplay.contains(kwTok) || queryStems.contains(stem(kwTok))) {
                        tokenExact = true;
                        break;
                    }
                }
                if (tokenExact) {
                    explicitKwBoost += 0.55;
                    priorityHits.add(orig);
                    if (queryUniqueDisplay.contains(nkw)) {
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

        if (headline == null && !priorityHits.isEmpty()) {
            headline = "Explicit keyword priority match";
        }
        return new KeywordPriorityResult(boost, exactMatch, headline, priorityHits);
    }

    private List<String> collectMatchedKeywords(
            List<String> queryUniqueDisplay,
            Set<String> queryStems,
            List<String> cleanQueryKeywords,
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
            for (String tok : queryUniqueDisplay) {
                String st = stem(tok);
                if (pd.termWeights.containsKey(st)) {
                    matched.add(tok);
                }
                if (matched.size() >= 6) break;
            }
        }
        if (matched.size() < 6) {
            for (String qkw : cleanQueryKeywords) {
                for (String tok : extractUniqueDisplayTokens(qkw)) {
                    if (pd.termWeights.containsKey(stem(tok))) {
                        matched.add(tok);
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
        String kwPreview = matchedKeywords.isEmpty()
                ? ""
                : " (" + String.join(", ", matchedKeywords.stream().limit(3).toList()) + ")";
        if (kwResult.headline != null) {
            return kwResult.headline + kwPreview + " · TF-IDF + BM25 verified";
        }
        if (cosine >= 0.25 && bm25 > 0.5) {
            return "Strong TF-IDF cosine & BM25 topical alignment" + kwPreview;
        }
        return "TF-IDF & BM25 lexical overlap" + kwPreview;
    }

    private boolean containsWordOrPhrase(String haystack, String needle) {
        if (haystack.equals(needle)) return true;
        String paddedHaystack = " " + haystack + " ";
        String paddedNeedle = " " + needle + " ";
        if (paddedHaystack.contains(paddedNeedle)) {
            return true;
        }
        return needle.length() >= 4 && haystack.contains(needle);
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

    private record PreparedDoc(
            IndexedDocument doc,
            Map<String, Double> termWeights,
            double length,
            String normTitle,
            List<String> normSecondary,
            Map<String, String> normToOriginalKeyword,
            Set<String> titleAndKeywordStems
    ) {}

    private record KeywordPriorityResult(
            double boost,
            boolean exactMatch,
            String headline,
            List<String> priorityHits
    ) {}
}

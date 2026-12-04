package com.insightnest.ml.vector;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.insightnest.agent.llm.AgentLlmProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Dense 256-dimensional Academic Embedding Engine.
 *
 * <p>Supports live query embeddings via Google Gemini ({@code text-embedding-004}) or OpenAI
 * ({@code text-embedding-3-small}) when {@code agent.embeddings.live-api=true} and an API key is
 * configured, AND provides a deterministic, sub-millisecond 256-dimensional Academic Concept-Manifold
 * + Signed Unigram/Bigram/Subword Feature Hashing engine ({@code local-semantic-256d}) so startup
 * indexing of 1,500+ items finishes in &lt; 500ms with zero external dependencies.
 */
@Component
public class EmbeddingClient {

    private static final Logger log = LoggerFactory.getLogger(EmbeddingClient.class);

    public static final int DIMENSION = 256;
    public static final int CONCEPT_DIMS = 32;
    public static final String LOCAL_PROVIDER = "local-semantic-256d";

    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9\\s]+");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");

    private static final Set<String> STOP_WORDS = Set.of(
            "a", "an", "the", "and", "or", "but", "of", "in", "on", "to", "for", "with", "by", "at", "from",
            "is", "are", "was", "were", "be", "been", "being", "that", "this", "these", "those", "as", "it",
            "its", "into", "about", "over", "after", "under", "between", "through", "during", "before",
            "all", "any", "both", "each", "few", "more", "most", "other", "some", "such", "no", "not", "only",
            "own", "same", "so", "than", "too", "very", "can", "will", "just", "should", "now", "we", "our",
            "you", "your", "they", "their", "which", "what", "where", "when", "how", "also", "using", "use",
            "used", "based", "via", "within", "across", "among", "have", "has", "had", "may", "might", "would"
    );

    public record ConceptCluster(int dimension, String label, List<String> terms) {
    }

    public record EmbeddingResult(float[] vector, String provider) {
    }

    /**
     * 32 curated Academic Concept Manifolds mapped into latent dimensions 0..31.
     * Synonyms and domain-equivalent terminology project onto identical latent coordinates,
     * enabling high cosine recall even when documents share zero surface words.
     */
    private static final List<ConceptCluster> CONCEPT_MANIFOLD = List.of(
            new ConceptCluster(0, "Deep Learning & Neural Architectures", List.of(
                    "neural", "deep learning", "transformer", "attention", "llm", "large language model",
                    "foundation model", "representation", "pytorch", "tensorflow", "backpropagation",
                    "cnn", "gnn", "diffusion", "generative ai", "pretraining", "fine tuning", "autoencoder")),
            new ConceptCluster(1, "Natural Language Processing & Speech", List.of(
                    "nlp", "natural language", "computational linguistics", "translation", "machine translation",
                    "sentiment", "tokenization", "bangla", "multilingual", "speech", "asr", "dialogue",
                    "question answering", "rag", "retrieval augmented", "corpus", "text mining", "semantics")),
            new ConceptCluster(2, "Computer Vision & Multimodal Imaging", List.of(
                    "computer vision", "image processing", "object detection", "segmentation", "multimodal",
                    "visual", "video", "3d reconstruction", "nerf", "radiology", "microscopy",
                    "hyperspectral", "optical", "photogrammetry", "scene understanding")),
            new ConceptCluster(3, "Statistical ML, Causal Inference & Optimization", List.of(
                    "machine learning", "bayesian", "probabilistic", "causal inference", "reinforcement learning",
                    "bandit", "convex", "stochastic", "gradient", "markov", "regression", "classification",
                    "clustering", "statistical learning", "uncertainty", "nonparametric", "monte carlo")),
            new ConceptCluster(4, "Hydrology, Flood Resilience & Water Resources", List.of(
                    "hydrology", "hydrological", "flood", "flooding", "river", "monsoon", "watershed", "delta",
                    "groundwater", "arsenic", "water", "irrigation", "drainage", "coastal", "estuary",
                    "bathymetry", "hydraulic", "salinity", "wetland", "brahmaputra", "ganges")),
            new ConceptCluster(5, "Climate Science, Atmospheric & Earth Observation", List.of(
                    "climate", "atmospheric", "meteorology", "carbon", "emissions", "greenhouse",
                    "deforestation", "remote sensing", "satellite", "geospatial", "gis", "drought",
                    "cyclone", "sea level", "earth observation", "adaptation", "mitigation", "warming")),
            new ConceptCluster(6, "Renewable Energy, Smart Grids & Power Systems", List.of(
                    "renewable", "solar", "photovoltaic", "wind turbine", "microgrid", "smart grid",
                    "battery", "energy storage", "hydrogen", "fuel cell", "power electronics", "inverter",
                    "decarbonization", "grid", "electrification", "clean energy")),
            new ConceptCluster(7, "Genomics, CRISPR & Computational Biology", List.of(
                    "genomics", "genomic", "genome", "crispr", "gene editing", "transcriptomics", "rna", "dna",
                    "sequencing", "proteomics", "protein", "bioinformatics", "phylogenetics", "single cell",
                    "epigenetics", "molecular biology", "mutation", "cell biology")),
            new ConceptCluster(8, "Clinical Medicine, Oncology & Biomedical Diagnostics", List.of(
                    "clinical", "oncology", "cancer", "tumor", "biomedical", "pathology", "biomarker",
                    "therapeutics", "trial", "cardiology", "patient", "triage", "ehr", "diagnostic",
                    "immunotherapy", "pharmacology", "drug discovery", "surgical", "medical")),
            new ConceptCluster(9, "Public Health, Epidemiology & Global Health", List.of(
                    "epidemiology", "public health", "infectious", "pandemic", "vaccine", "immunology",
                    "pathogen", "antimicrobial", "malaria", "dengue", "cholera", "maternal", "nutrition",
                    "surveillance", "global health", "biostatistics", "healthcare")),
            new ConceptCluster(10, "Neuroscience, Brain Imaging & Cognition", List.of(
                    "neuroscience", "cognitive", "brain", "neural decoding", "eeg", "fmri", "neuroimaging",
                    "bci", "synaptic", "connectome", "neurodegenerative", "alzheimer", "psychology",
                    "perception", "behavioral", "psychiatric")),
            new ConceptCluster(11, "Robotics, Autonomous Systems & Control", List.of(
                    "robotics", "robot", "robotic", "control", "slam", "autonomous", "drone", "uav",
                    "aerial", "legged", "manipulation", "kinematics", "locomotion", "mechatronics",
                    "actuator", "trajectory", "motion planning", "navigation")),
            new ConceptCluster(12, "Embedded Systems, VLSI & Edge IoT", List.of(
                    "embedded", "sensor", "sensors", "iot", "edge computing", "fpga", "asic", "vlsi",
                    "microcontroller", "firmware", "tinyml", "wearable", "wireless sensor", "low power",
                    "hardware", "cyber physical", "semiconductor", "circuit")),
            new ConceptCluster(13, "Cybersecurity, Cryptography & Privacy", List.of(
                    "cryptography", "cryptographic", "security", "cybersecurity", "privacy", "zero knowledge",
                    "zkp", "post quantum", "encryption", "differential privacy", "intrusion", "malware",
                    "authentication", "adversarial", "attestation", "federated learning")),
            new ConceptCluster(14, "Distributed Systems, Cloud & Networking", List.of(
                    "distributed", "consensus", "byzantine", "cloud", "kubernetes", "microservices",
                    "5g", "6g", "wireless", "protocol", "latency", "throughput", "operating system",
                    "kernel", "compiler", "parallel", "high performance computing", "hpc")),
            new ConceptCluster(15, "Software Engineering, Verification & Programming Languages", List.of(
                    "software engineering", "program analysis", "formal verification", "model checking",
                    "static analysis", "fuzzing", "testing", "debugging", "refactoring", "type system",
                    "programming language", "devops", "reliability", "theorem proving")),
            new ConceptCluster(16, "Data Systems, Knowledge Graphs & Retrieval", List.of(
                    "database", "sql", "query optimization", "data warehouse", "streaming", "graph",
                    "knowledge graph", "vector database", "indexing", "information retrieval", "recommender",
                    "data engineering", "big data", "analytics")),
            new ConceptCluster(17, "Human-Computer Interaction, Accessibility & EdTech", List.of(
                    "hci", "human computer", "usability", "accessibility", "assistive", "visualization",
                    "augmented reality", "virtual reality", "xr", "edtech", "pedagogy", "crowdsourcing",
                    "interaction design", "collaborative")),
            new ConceptCluster(18, "Quantum Physics, Photonics & Astrophysics", List.of(
                    "quantum", "qubit", "entanglement", "superconducting", "photonics", "laser", "optics",
                    "plasmonics", "condensed matter", "topological", "spintronics", "astrophysics",
                    "cosmology", "particle physics", "relativity")),
            new ConceptCluster(19, "Materials Science, Nanotechnology & Chemistry", List.of(
                    "materials", "nanotechnology", "nanomaterials", "graphene", "polymer", "catalysis",
                    "electrochemistry", "perovskite", "metallurgy", "composite", "chemical engineering",
                    "thermodynamics", "membrane", "thin film", "organic chemistry")),
            new ConceptCluster(20, "Civil, Structural & Urban Infrastructure", List.of(
                    "civil engineering", "structural", "seismic", "earthquake", "concrete", "geotechnical",
                    "bridge", "transportation", "traffic", "transit", "urban planning", "smart city",
                    "construction", "pavement", "architecture")),
            new ConceptCluster(21, "Agriculture, Ecology, Marine & Food Security", List.of(
                    "agriculture", "agronomy", "crop", "rice", "aquaculture", "fisheries", "soil",
                    "forestry", "biodiversity", "ecology", "conservation", "microplastic", "marine",
                    "oceanography", "food security", "sustainable")),
            new ConceptCluster(22, "Economics, Econometrics & Development", List.of(
                    "econometrics", "economics", "economic", "macroeconomics", "microeconomics",
                    "development", "poverty", "microfinance", "labor", "trade", "fiscal", "monetary",
                    "inequality", "industrial", "randomized controlled")),
            new ConceptCluster(23, "Public Policy, Law, Governance & Ethics", List.of(
                    "policy", "governance", "regulation", "constitutional", "international law", "law",
                    "human rights", "ethics", "fairness", "accountability", "diplomacy", "geopolitics",
                    "migration", "institutions", "democracy", "justice")),
            new ConceptCluster(24, "Finance, Operations Research & Mechanism Design", List.of(
                    "finance", "financial", "fintech", "portfolio", "actuarial", "supply chain",
                    "logistics", "operations research", "scheduling", "integer programming",
                    "game theory", "mechanism design", "auction")),
            new ConceptCluster(25, "Pure & Applied Mathematics", List.of(
                    "mathematics", "mathematical", "algebra", "topology", "differential equation", "pde",
                    "numerical analysis", "combinatorics", "number theory", "geometry", "harmonic",
                    "dynamical systems", "measure theory")),
            new ConceptCluster(26, "Humanities, History, Linguistics & Sociology", List.of(
                    "history", "historical", "philosophy", "sociology", "anthropology", "literature",
                    "heritage", "archaeology", "ethnography", "cultural", "gender", "media", "humanities")),
            new ConceptCluster(27, "Scholarships, Fellowships & Full Stipends", List.of(
                    "fellowship", "stipend", "tuition", "scholarship", "grant", "fully funded", "waiver",
                    "bursary", "financial aid", "allowance", "living allowance", "airfare", "daad",
                    "chevening", "fulbright", "commonwealth", "erasmus", "mext", "gates", "rhodes")),
            new ConceptCluster(28, "Doctoral & Postdoctoral Research Pathways", List.of(
                    "phd", "doctoral", "doctorate", "dphil", "postdoctoral", "dissertation", "thesis",
                    "supervisor", "principal investigator", "laboratory", "graduate school", "viva")),
            new ConceptCluster(29, "Master's & Postgraduate Degree Tracks", List.of(
                    "msc", "master", "masters", "mphil", "mba", "meng", "postgraduate", "coursework",
                    "capstone", "practicum", "curriculum", "admissions", "applicant")),
            new ConceptCluster(30, "Academic Publishing, Peer Review & Open Science", List.of(
                    "journal", "conference", "peer review", "manuscript", "citation", "impact factor",
                    "open access", "reproducibility", "benchmark", "dataset", "doi", "preprint",
                    "rebuttal", "proceedings", "quartile")),
            new ConceptCluster(31, "Philanthropic Grants, Milestones & IRB Governance", List.of(
                    "micro grant", "tranche", "milestone", "deliverable", "irb", "ethics approval",
                    "nda", "intellectual property", "patent", "translational", "pilot", "seed funding",
                    "philanthropy", "disclosure", "budget"))
    );

    private final ObjectMapper objectMapper;
    private final AgentLlmProperties llmProperties;
    private final boolean liveApiEnabled;
    private final HttpClient httpClient;
    private final Map<String, List<Integer>> unigramConceptIndex;
    private final List<PhraseTrigger> phraseTriggers;

    private record PhraseTrigger(String phrase, int dimension) {
    }

    public EmbeddingClient() {
        this(new ObjectMapper(), new AgentLlmProperties(), false);
    }

    @Autowired
    public EmbeddingClient(
            ObjectMapper objectMapper,
            AgentLlmProperties llmProperties,
            @Value("${agent.embeddings.live-api:false}") boolean liveApiEnabled
    ) {
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.llmProperties = llmProperties != null ? llmProperties : new AgentLlmProperties();
        this.liveApiEnabled = liveApiEnabled;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(6))
                .build();

        Map<String, List<Integer>> uniIdx = new HashMap<>();
        List<PhraseTrigger> phrases = new ArrayList<>();
        for (ConceptCluster cluster : CONCEPT_MANIFOLD) {
            for (String rawTerm : cluster.terms()) {
                String norm = normalize(rawTerm);
                if (norm.contains(" ")) {
                    phrases.add(new PhraseTrigger(" " + norm + " ", cluster.dimension()));
                } else if (!norm.isEmpty()) {
                    uniIdx.computeIfAbsent(norm, k -> new ArrayList<>()).add(cluster.dimension());
                    String stemmed = lightStem(norm);
                    if (!stemmed.equals(norm)) {
                        uniIdx.computeIfAbsent(stemmed, k -> new ArrayList<>()).add(cluster.dimension());
                    }
                }
            }
        }
        this.unigramConceptIndex = uniIdx;
        this.phraseTriggers = phrases;
    }

    public boolean isLiveApiActive() {
        if (!liveApiEnabled || llmProperties == null) {
            return false;
        }
        return hasText(llmProperties.getGemini().getApiKey())
                || hasText(llmProperties.getOpenai().getApiKey());
    }

    public String activeProviderSummary() {
        if (liveApiEnabled && llmProperties != null) {
            if (hasText(llmProperties.getGemini().getApiKey())) {
                return "gemini:text-embedding-004 + " + LOCAL_PROVIDER;
            }
            if (hasText(llmProperties.getOpenai().getApiKey())) {
                return "openai:text-embedding-3-small + " + LOCAL_PROVIDER;
            }
        }
        return LOCAL_PROVIDER;
    }

    /**
     * Computes a 256-dim embedding using live Gemini/OpenAI API when explicitly enabled via
     * {@code agent.embeddings.live-api=true} and an API key is present, falling back seamlessly
     * to deterministic {@code local-semantic-256d}.
     */
    public EmbeddingResult embed(String text) {
        if (liveApiEnabled && llmProperties != null) {
            if (hasText(llmProperties.getGemini().getApiKey())) {
                try {
                    float[] vec = callGeminiEmbedding(text);
                    if (vec != null && vec.length == DIMENSION) {
                        return new EmbeddingResult(vec, "gemini:text-embedding-004");
                    }
                } catch (Exception ex) {
                    log.debug("Gemini live embedding fell back to local-semantic-256d: {}", ex.getMessage());
                }
            }
            if (hasText(llmProperties.getOpenai().getApiKey())) {
                try {
                    float[] vec = callOpenAiEmbedding(text);
                    if (vec != null && vec.length == DIMENSION) {
                        return new EmbeddingResult(vec, "openai:text-embedding-3-small");
                    }
                } catch (Exception ex) {
                    log.debug("OpenAI live embedding fell back to local-semantic-256d: {}", ex.getMessage());
                }
            }
        }
        return new EmbeddingResult(embedLocal256d(text), LOCAL_PROVIDER);
    }

    /**
     * Deterministic, sub-millisecond 256-dimensional Academic Concept-Manifold + Signed Feature Hashing
     * dense vectorizer. Dimensions 0..31 encode curated scholarly concept manifolds; dimensions 32..255
     * encode signed Murmur/FNV projections of stemmed unigrams, bigrams, and 4-gram character subwords.
     */
    public float[] embedLocal256d(String rawText) {
        float[] vec = new float[DIMENSION];
        String norm = normalize(rawText);
        if (norm.isEmpty()) {
            vec[0] = 1.0f;
            return vec;
        }

        String padded = " " + norm + " ";
        int[] conceptHits = new int[CONCEPT_DIMS];

        // 1. Multi-word academic phrase concept hits
        for (PhraseTrigger trigger : phraseTriggers) {
            int idx = padded.indexOf(trigger.phrase());
            while (idx >= 0) {
                conceptHits[trigger.dimension()] += 2;
                idx = padded.indexOf(trigger.phrase(), idx + trigger.phrase().length() - 1);
            }
        }

        String[] rawTokens = norm.split(" ");
        List<String> tokens = new ArrayList<>(rawTokens.length);
        List<String> stems = new ArrayList<>(rawTokens.length);
        Map<String, Integer> stemTf = new HashMap<>();

        for (String tok : rawTokens) {
            if (tok.length() < 2 || STOP_WORDS.contains(tok)) {
                continue;
            }
            tokens.add(tok);
            String st = lightStem(tok);
            stems.add(st);
            stemTf.merge(st, 1, Integer::sum);

            List<Integer> dims = unigramConceptIndex.get(tok);
            if (dims != null) {
                for (int d : dims) {
                    conceptHits[d] += 1;
                }
            } else {
                List<Integer> stemDims = unigramConceptIndex.get(st);
                if (stemDims != null) {
                    for (int d : stemDims) {
                        conceptHits[d] += 1;
                    }
                }
            }
        }

        // Project concept hits into latent coordinates 0..31 with sublinear dampening
        for (int d = 0; d < CONCEPT_DIMS; d++) {
            if (conceptHits[d] > 0) {
                vec[d] = (float) (3.25 * Math.log1p(conceptHits[d]));
            }
        }

        // 2. Signed feature hashing across dimensions 32..255 (224 hashed coordinates)
        final int hashSpan = DIMENSION - CONCEPT_DIMS;
        for (Map.Entry<String, Integer> entry : stemTf.entrySet()) {
            String stem = entry.getKey();
            float weight = (float) (1.0 + Math.log(entry.getValue()));
            projectSignedFeature(vec, "u:" + stem, weight, hashSpan);
            // Second independent hash probe reduces collision variance (CountSketch style)
            projectSignedFeature(vec, "u2:" + stem, weight * 0.55f, hashSpan);
        }

        // Adjacent stemmed bigrams
        for (int i = 0; i < stems.size() - 1; i++) {
            String bigram = stems.get(i) + "_" + stems.get(i + 1);
            projectSignedFeature(vec, "b:" + bigram, 1.15f, hashSpan);
        }

        // Character 4-gram subwords for morphological & scientific compound alignment
        LinkedHashSet<String> uniqueTokens = new LinkedHashSet<>(tokens);
        for (String tok : uniqueTokens) {
            if (tok.length() >= 4) {
                String framed = "#" + tok + "#";
                for (int i = 0; i <= framed.length() - 4; i++) {
                    String sub = framed.substring(i, i + 4);
                    projectSignedFeature(vec, "g:" + sub, 0.32f, hashSpan);
                }
            }
        }

        return l2Normalize(vec);
    }

    private void projectSignedFeature(float[] vec, String feature, float weight, int hashSpan) {
        int h = fnv1a32(feature);
        int bucket = CONCEPT_DIMS + (Math.floorMod(h >>> 1, hashSpan));
        float sign = ((h & 1) == 0) ? 1.0f : -1.0f;
        vec[bucket] += sign * weight;
    }

    private float[] callGeminiEmbedding(String text) throws Exception {
        AgentLlmProperties.Provider g = llmProperties.getGemini();
        ObjectNode root = objectMapper.createObjectNode();
        root.put("model", "models/text-embedding-004");
        root.put("outputDimensionality", DIMENSION);
        ObjectNode content = root.putObject("content");
        content.putArray("parts").addObject().put("text", text == null ? "" : text);

        String url = g.normalizedBaseUrl() + "/models/text-embedding-004:embedContent?key=" + g.getApiKey();
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(root)))
                .build();
        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() / 100 != 2) {
            throw new IllegalStateException("Gemini embedding HTTP " + res.statusCode());
        }
        JsonNode values = objectMapper.readTree(res.body()).path("embedding").path("values");
        if (!values.isArray() || values.isEmpty()) {
            throw new IllegalStateException("Gemini embedding returned empty values");
        }
        float[] vec = new float[DIMENSION];
        int copyLen = Math.min(DIMENSION, values.size());
        for (int i = 0; i < copyLen; i++) {
            vec[i] = (float) values.get(i).asDouble(0.0);
        }
        return l2Normalize(vec);
    }

    private float[] callOpenAiEmbedding(String text) throws Exception {
        AgentLlmProperties.Provider o = llmProperties.getOpenai();
        ObjectNode root = objectMapper.createObjectNode();
        root.put("model", "text-embedding-3-small");
        root.put("input", text == null ? "" : text);
        root.put("dimensions", DIMENSION);

        String url = o.normalizedBaseUrl() + "/embeddings";
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + o.getApiKey())
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(root)))
                .build();
        HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() / 100 != 2) {
            throw new IllegalStateException("OpenAI embedding HTTP " + res.statusCode());
        }
        JsonNode data = objectMapper.readTree(res.body()).path("data");
        if (!data.isArray() || data.isEmpty()) {
            throw new IllegalStateException("OpenAI embedding returned empty data");
        }
        JsonNode emb = data.get(0).path("embedding");
        float[] vec = new float[DIMENSION];
        int copyLen = Math.min(DIMENSION, emb.size());
        for (int i = 0; i < copyLen; i++) {
            vec[i] = (float) emb.get(i).asDouble(0.0);
        }
        return l2Normalize(vec);
    }

    public static float[] l2Normalize(float[] vec) {
        double sumSq = 0.0;
        for (float v : vec) {
            sumSq += (double) v * v;
        }
        if (sumSq <= 1e-12) {
            vec[0] = 1.0f;
            return vec;
        }
        float invNorm = (float) (1.0 / Math.sqrt(sumSq));
        for (int i = 0; i < vec.length; i++) {
            vec[i] *= invNorm;
        }
        return vec;
    }

    public static double cosineSimilarity(float[] a, float[] b) {
        if (a == null || b == null || a.length == 0 || b.length == 0) {
            return 0.0;
        }
        int len = Math.min(a.length, b.length);
        double dot = 0.0;
        double normA = 0.0;
        double normB = 0.0;
        for (int i = 0; i < len; i++) {
            dot += (double) a[i] * b[i];
            normA += (double) a[i] * a[i];
            normB += (double) b[i] * b[i];
        }
        if (normA <= 1e-12 || normB <= 1e-12) {
            return 0.0;
        }
        double cos = dot / (Math.sqrt(normA) * Math.sqrt(normB));
        return Math.max(-1.0, Math.min(1.0, cos));
    }

    public List<String> sharedConceptLabels(float[] a, float[] b, int limit) {
        if (a == null || b == null) {
            return List.of();
        }
        int len = Math.min(CONCEPT_DIMS, Math.min(a.length, b.length));
        record ScoredConcept(String label, double product) {
        }
        List<ScoredConcept> hits = new ArrayList<>();
        for (int d = 0; d < len; d++) {
            if (a[d] > 0.02f && b[d] > 0.02f) {
                hits.add(new ScoredConcept(CONCEPT_MANIFOLD.get(d).label(), (double) a[d] * b[d]));
            }
        }
        hits.sort(Comparator.comparingDouble(ScoredConcept::product).reversed());
        return hits.stream().limit(limit).map(ScoredConcept::label).toList();
    }

    public List<String> topConceptLabels(float[] v, int limit) {
        if (v == null) {
            return List.of();
        }
        int len = Math.min(CONCEPT_DIMS, v.length);
        record ScoredConcept(String label, float weight) {
        }
        List<ScoredConcept> hits = new ArrayList<>();
        for (int d = 0; d < len; d++) {
            if (v[d] > 0.02f) {
                hits.add(new ScoredConcept(CONCEPT_MANIFOLD.get(d).label(), v[d]));
            }
        }
        hits.sort(Comparator.comparingDouble(ScoredConcept::weight).reversed());
        return hits.stream().limit(limit).map(ScoredConcept::label).toList();
    }

    public static String serializeVector(float[] vector) {
        if (vector == null || vector.length == 0) {
            return "[]";
        }
        StringBuilder sb = new StringBuilder(vector.length * 8 + 2);
        sb.append('[');
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) sb.append(',');
            float rounded = Math.round(vector[i] * 100000.0f) / 100000.0f;
            if (rounded == 0.0f) {
                sb.append('0');
            } else {
                sb.append(rounded);
            }
        }
        sb.append(']');
        return sb.toString();
    }

    public static float[] deserializeVector(String json) {
        if (json == null || json.isBlank()) {
            return new float[DIMENSION];
        }
        String trimmed = json.trim();
        int start = trimmed.indexOf('[');
        int end = trimmed.lastIndexOf(']');
        if (start < 0 || end <= start) {
            return new float[DIMENSION];
        }
        String body = trimmed.substring(start + 1, end).trim();
        if (body.isEmpty()) {
            return new float[DIMENSION];
        }
        String[] parts = body.split(",");
        float[] vec = new float[parts.length];
        for (int i = 0; i < parts.length; i++) {
            try {
                vec[i] = Float.parseFloat(parts[i].trim());
            } catch (NumberFormatException ignored) {
                vec[i] = 0.0f;
            }
        }
        return vec;
    }

    public static String sha256Hex(String content) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(64);
            for (byte b : digest) {
                hex.append(Character.forDigit((b >> 4) & 0xF, 16));
                hex.append(Character.forDigit(b & 0xF, 16));
            }
            return hex.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    public static String normalize(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String decomposed = Normalizer.normalize(raw, Normalizer.Form.NFKD)
                .replaceAll("\\p{M}+", "");
        String cleaned = NON_ALNUM.matcher(decomposed.toLowerCase(Locale.ROOT)).replaceAll(" ");
        return WHITESPACE.matcher(cleaned).replaceAll(" ").trim();
    }

    public static String lightStem(String token) {
        if (token == null || token.length() <= 3) {
            return token == null ? "" : token;
        }
        String t = token;
        if (t.endsWith("ies") && t.length() > 4) {
            t = t.substring(0, t.length() - 3) + "y";
        } else if (t.endsWith("es") && t.length() > 5 && (t.endsWith("sses") || t.endsWith("ches") || t.endsWith("shes"))) {
            t = t.substring(0, t.length() - 2);
        } else if (t.endsWith("s") && !t.endsWith("ss") && !t.endsWith("us") && !t.endsWith("is") && t.length() > 4) {
            t = t.substring(0, t.length() - 1);
        }
        if (t.endsWith("ing") && t.length() > 5) {
            t = t.substring(0, t.length() - 3);
        } else if (t.endsWith("tion") && t.length() > 6) {
            t = t.substring(0, t.length() - 3);
        } else if (t.endsWith("ical") && t.length() > 6) {
            t = t.substring(0, t.length() - 2);
        } else if (t.endsWith("ed") && t.length() > 5) {
            t = t.substring(0, t.length() - 2);
        }
        return t;
    }

    private static int fnv1a32(String s) {
        int hash = 0x811c9dc5;
        for (int i = 0; i < s.length(); i++) {
            hash ^= s.charAt(i);
            hash *= 0x01000193;
        }
        // Murmur3 finalizer avalanche
        hash ^= (hash >>> 16);
        hash *= 0x85ebca6b;
        hash ^= (hash >>> 13);
        hash *= 0xc2b2ae35;
        hash ^= (hash >>> 16);
        return hash;
    }

    private static boolean hasText(String s) {
        return s != null && !s.isBlank();
    }
}

package com.insightnest.ml;

import com.insightnest.exception.ApiException;
import com.insightnest.ml.dto.DisciplineProbabilityDto;
import com.insightnest.ml.dto.TextClassificationDto;
import com.insightnest.ml.dto.TextClassificationRequest;
import com.insightnest.ml.vector.EmbeddingClient;
import org.springframework.http.HttpStatus;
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
import java.util.Set;

/**
 * Multinomial Naive Bayes Academic Text Classifier with Laplace/Lidstone smoothing
 * ({@code alpha = 0.5}) across 8 canonical scholarly disciplines.
 *
 * <p>Powers live auto-tagging and category recommendation in Community Forums and
 * Stage 1 Discipline Classification in the Publishing Hub.
 */
@Component
public class AcademicNaiveBayesClassifier {

    public static final double LAPLACE_ALPHA = 0.5;
    public static final String MODEL_LABEL = "Multinomial Naive Bayes (Laplace alpha=0.5, 8 Disciplines)";

    private record DisciplineTrainingSpec(
            String discipline,
            String defaultTag,
            List<String> exemplarDocuments
    ) {
    }

    private static final List<DisciplineTrainingSpec> TRAINING_CORPUS = List.of(
            new DisciplineTrainingSpec(
                    "Artificial Intelligence & Data Science",
                    "machine-learning",
                    List.of(
                            "deep learning neural network transformer attention large language model llm pretraining fine tuning pytorch",
                            "natural language processing nlp retrieval augmented generation rag machine translation bangla multilingual sentiment",
                            "computer vision image segmentation multimodal diffusion representation learning reinforcement learning bayesian inference",
                            "graph neural networks causal machine learning benchmark dataset ablation study classification clustering gradient"
                    )
            ),
            new DisciplineTrainingSpec(
                    "Cybersecurity, Systems & Software Engineering",
                    "systems-security",
                    List.of(
                            "cryptography zero knowledge proof post quantum encryption differential privacy federated security authentication",
                            "distributed systems consensus byzantine fault tolerance cloud kubernetes microservices wireless 5g 6g networking",
                            "software engineering formal verification static analysis fuzzing compiler program analysis testing debugging",
                            "database query optimization streaming data warehouse operating system kernel latency throughput malware intrusion"
                    )
            ),
            new DisciplineTrainingSpec(
                    "Robotics, Control & Electrical Engineering",
                    "robotics-control",
                    List.of(
                            "robotics autonomous drone uav visual inertial slam motion planning trajectory kinematics legged manipulation",
                            "control theory mechatronics embedded systems sensor fusion microcontroller fpga vlsi asic hardware low power",
                            "smart grid power electronics photovoltaic inverter renewable microgrid energy storage battery wireless sensor iot",
                            "tinyml cyber physical systems signal processing radar lidar actuator feedback loop navigation"
                    )
            ),
            new DisciplineTrainingSpec(
                    "Climate, Hydrology & Environmental Engineering",
                    "climate-hydrology",
                    List.of(
                            "hydrology flood forecasting monsoon river basin watershed delta groundwater arsenic contamination water quality",
                            "climate change atmospheric carbon emissions remote sensing satellite earth observation deforestation drought cyclone",
                            "civil structural seismic earthquake geotechnical coastal resilience irrigation drainage salinity wetland ecology",
                            "sustainable agriculture crop food security marine microplastic biodiversity conservation urban sustainability"
                    )
            ),
            new DisciplineTrainingSpec(
                    "Biomedical, Genomics & Public Health",
                    "biomedical-genomics",
                    List.of(
                            "genomics crispr gene editing single cell rna sequencing proteomics protein folding bioinformatics mutation",
                            "clinical oncology cancer biomarker pathology radiology medical imaging diagnostics drug discovery therapeutics",
                            "epidemiology public health infectious disease vaccine immunology dengue malaria cholera maternal biostatistics",
                            "neuroscience brain neuroimaging fmri eeg cognitive neurodegenerative clinical trial ehr patient triage"
                    )
            ),
            new DisciplineTrainingSpec(
                    "Quantum, Materials & Physical Sciences",
                    "quantum-materials",
                    List.of(
                            "quantum computing qubit entanglement superconducting photonics laser optics plasmonics condensed matter topological",
                            "materials science nanotechnology nanomaterials graphene perovskite polymer catalysis electrochemistry thin film",
                            "chemical engineering thermodynamics membrane synthesis astrophysics cosmology particle physics semiconductor",
                            "pure applied mathematics partial differential equations pde numerical analysis topology algebra dynamical systems"
                    )
            ),
            new DisciplineTrainingSpec(
                    "Economics, Finance & Development Policy",
                    "economics-policy",
                    List.of(
                            "econometrics causal inference randomized controlled trial development economics poverty microfinance inequality",
                            "macroeconomics monetary fiscal trade labor industrial organization quantitative finance fintech portfolio risk",
                            "operations research supply chain logistics game theory mechanism design integer programming auction market",
                            "economic growth household survey panel data instrumental variables difference in differences regression"
                    )
            ),
            new DisciplineTrainingSpec(
                    "Humanities, Law & Global Governance",
                    "governance-humanities",
                    List.of(
                            "public policy constitutional international law human rights governance regulation ai ethics accountability fairness",
                            "sociology anthropology history philosophy literature cultural heritage postcolonial migration diplomacy geopolitics",
                            "higher education pedagogy edtech accessibility human computer interaction usability qualitative ethnography",
                            "institutional governance open science research ethics academic publishing peer review copyright"
                    )
            )
    );

    private static final Set<String> STOP_TOKENS = Set.of(
            "a", "an", "the", "and", "or", "but", "of", "in", "on", "to", "for", "with", "by", "at", "from",
            "is", "are", "was", "were", "be", "been", "that", "this", "these", "those", "as", "it", "its",
            "into", "about", "how", "what", "why", "when", "where", "which", "who", "can", "should", "would",
            "could", "our", "we", "my", "i", "you", "your", "their", "have", "has", "had", "using", "based",
            "paper", "study", "research", "analysis", "question", "help", "looking", "advice", "any"
    );

    private final List<String> disciplines;
    private final Map<String, String> defaultTagByDiscipline;
    private final Map<String, Map<String, Double>> termCountsByClass;
    private final Map<String, Double> totalWeightByClass;
    private final Map<String, Double> logPriorByClass;
    private final Set<String> vocabulary;

    public AcademicNaiveBayesClassifier() {
        this.disciplines = new ArrayList<>();
        this.defaultTagByDiscipline = new HashMap<>();
        this.termCountsByClass = new LinkedHashMap<>();
        this.totalWeightByClass = new HashMap<>();
        this.logPriorByClass = new HashMap<>();
        this.vocabulary = new HashSet<>();

        int totalDocs = TRAINING_CORPUS.stream().mapToInt(s -> s.exemplarDocuments().size()).sum();

        for (DisciplineTrainingSpec spec : TRAINING_CORPUS) {
            String c = spec.discipline();
            disciplines.add(c);
            defaultTagByDiscipline.put(c, spec.defaultTag());
            logPriorByClass.put(c, Math.log((double) spec.exemplarDocuments().size() / totalDocs));

            Map<String, Double> counts = new HashMap<>();
            double sum = 0.0;
            for (String doc : spec.exemplarDocuments()) {
                List<String> features = extractNbFeatures(doc);
                for (String feat : features) {
                    double w = feat.contains("_") ? 1.6 : 1.0;
                    counts.merge(feat, w, Double::sum);
                    sum += w;
                    vocabulary.add(feat);
                }
            }
            termCountsByClass.put(c, counts);
            totalWeightByClass.put(c, sum);
        }
    }

    public TextClassificationDto classify(TextClassificationRequest request) {
        String title = request != null && request.title() != null ? request.title().trim() : "";
        String body = request != null && request.text() != null ? request.text().trim() : "";
        if (title.isEmpty() && body.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Text is required for Naive Bayes classification");
        }

        // Weight title tokens 2x relative to body tokens
        String combined = title.isEmpty() ? body : (title + " " + title + " " + body);
        List<String> docFeatures = extractNbFeatures(combined);

        Map<String, Integer> docTf = new HashMap<>();
        for (String feat : docFeatures) {
            docTf.merge(feat, 1, Integer::sum);
        }

        int vocabSize = Math.max(1, vocabulary.size());
        double[] logPosteriors = new double[disciplines.size()];
        double maxLog = Double.NEGATIVE_INFINITY;

        for (int i = 0; i < disciplines.size(); i++) {
            String c = disciplines.get(i);
            Map<String, Double> classCounts = termCountsByClass.get(c);
            double denom = totalWeightByClass.get(c) + LAPLACE_ALPHA * vocabSize;
            double logProb = logPriorByClass.get(c);

            for (Map.Entry<String, Integer> entry : docTf.entrySet()) {
                String term = entry.getKey();
                double countInClass = classCounts.getOrDefault(term, 0.0);
                // Known domain terms carry full likelihood; unseen terms cancel uniformly across balanced priors
                if (vocabulary.contains(term)) {
                    logProb += entry.getValue() * Math.log((countInClass + LAPLACE_ALPHA) / denom);
                }
            }
            logPosteriors[i] = logProb;
            if (logProb > maxLog) {
                maxLog = logProb;
            }
        }

        // Exact log-sum-exp normalization
        double sumExp = 0.0;
        double[] probs = new double[disciplines.size()];
        for (int i = 0; i < disciplines.size(); i++) {
            probs[i] = Math.exp(logPosteriors[i] - maxLog);
            sumExp += probs[i];
        }

        record ScoredDiscipline(String discipline, double prob) {
        }
        List<ScoredDiscipline> ranked = new ArrayList<>(disciplines.size());
        for (int i = 0; i < disciplines.size(); i++) {
            ranked.add(new ScoredDiscipline(disciplines.get(i), probs[i] / sumExp));
        }
        ranked.sort(Comparator.comparingDouble(ScoredDiscipline::prob).reversed());

        // Round percentages cleanly so distribution sums to 100%
        int[] rounded = new int[ranked.size()];
        int runningSum = 0;
        for (int i = 0; i < ranked.size(); i++) {
            rounded[i] = (int) Math.round(ranked.get(i).prob() * 100.0);
            runningSum += rounded[i];
        }
        if (runningSum != 100 && rounded.length > 0) {
            rounded[0] = Math.max(1, Math.min(99, rounded[0] + (100 - runningSum)));
        }

        List<DisciplineProbabilityDto> distribution = new ArrayList<>(ranked.size());
        for (int i = 0; i < ranked.size(); i++) {
            distribution.add(new DisciplineProbabilityDto(ranked.get(i).discipline(), rounded[i]));
        }

        String primaryDiscipline = ranked.get(0).discipline();
        int confidence = Math.max(15, Math.min(99, rounded[0]));
        String suggestedCategory = inferForumCategory(title + " " + body);
        List<String> suggestedTags = buildSuggestedTags(title + " " + body, primaryDiscipline);

        return new TextClassificationDto(
                primaryDiscipline,
                confidence,
                suggestedCategory,
                suggestedTags,
                MODEL_LABEL,
                distribution
        );
    }

    private List<String> extractNbFeatures(String raw) {
        String norm = EmbeddingClient.normalize(raw);
        if (norm.isEmpty()) {
            return List.of();
        }
        String[] parts = norm.split(" ");
        List<String> stems = new ArrayList<>();
        for (String tok : parts) {
            if (tok.length() < 2 || STOP_TOKENS.contains(tok)) continue;
            stems.add(EmbeddingClient.lightStem(tok));
        }
        List<String> features = new ArrayList<>(stems.size() * 2);
        features.addAll(stems);
        for (int i = 0; i < stems.size() - 1; i++) {
            features.add(stems.get(i) + "_" + stems.get(i + 1));
        }
        return features;
    }

    /**
     * Maps academic intent cues to Forums.tsx's 6 canonical categories:
     * Methodology, Admissions, Scholarships, Research, Publishing, Open Science.
     */
    private String inferForumCategory(String rawText) {
        String norm = " " + EmbeddingClient.normalize(rawText) + " ";
        if (containsAny(norm, " scholarship ", " stipend ", " fellowship ", " fully funded ", " daad ", " chevening ", " fulbright ", " tuition waiver ")) {
            return "Scholarships";
        }
        if (containsAny(norm, " admission ", " admissions ", " sop ", " statement of purpose ", " cgpa ", " ielts ", " toefl ", " gre ", " applicant ")) {
            return "Admissions";
        }
        if (containsAny(norm, " reviewer ", " rebuttal ", " manuscript ", " journal ", " camera ready ", " peer review ", " venue ", " apc ")) {
            return "Publishing";
        }
        if (containsAny(norm, " open science ", " reproducibility ", " open source ", " dataset release ", " replication ", " zenodo ", " license ")) {
            return "Open Science";
        }
        if (containsAny(norm, " ablation ", " p value ", " causal ", " estimator ", " baseline ", " variance ", " protocol ", " methodology ", " convergence ")) {
            return "Methodology";
        }
        return "Research";
    }

    private List<String> buildSuggestedTags(String rawText, String primaryDiscipline) {
        String norm = EmbeddingClient.normalize(rawText);
        Map<String, Integer> freq = new LinkedHashMap<>();
        Map<String, Double> classTerms = termCountsByClass.getOrDefault(primaryDiscipline, Map.of());

        for (String tok : norm.split(" ")) {
            if (tok.length() < 3 || STOP_TOKENS.contains(tok)) continue;
            String st = EmbeddingClient.lightStem(tok);
            int boost = classTerms.containsKey(st) ? 3 : 1;
            freq.merge(tok, boost, Integer::sum);
        }

        LinkedHashSet<String> tags = new LinkedHashSet<>();
        String defaultTag = defaultTagByDiscipline.get(primaryDiscipline);
        if (defaultTag != null) {
            tags.add(defaultTag);
        }

        freq.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .map(Map.Entry::getKey)
                .filter(t -> t.length() >= 3 && t.length() <= 24)
                .limit(6)
                .forEach(t -> {
                    if (tags.size() < 5) {
                        tags.add(t);
                    }
                });

        return new ArrayList<>(tags);
    }

    private static boolean containsAny(String haystack, String... needles) {
        for (String n : needles) {
            if (haystack.contains(n)) return true;
        }
        return false;
    }
}

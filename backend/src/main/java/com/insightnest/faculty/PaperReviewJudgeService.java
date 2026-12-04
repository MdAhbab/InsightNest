package com.insightnest.faculty;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.admin.ai.AiProviderCascadeService;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.LlmException;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.PaperReviewVerdictDto;
import com.insightnest.faculty.dto.VerifyPaperReviewRequest;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class PaperReviewJudgeService {

    private static final Logger log = LoggerFactory.getLogger(PaperReviewJudgeService.class);

    public static final String PROVIDER_GEMINI = "gemini";
    public static final String PROVIDER_LOCAL_JUDGE = "section-cross-check";

    private static final int MIN_REVIEW_WORDS = 22;
    private static final int VERIFICATION_THRESHOLD = 55;

    private static final Pattern WORD_TOKEN = Pattern.compile("[a-z0-9]+");
    private static final Pattern JSON_BLOCK = Pattern.compile("\\{[\\s\\S]*\\}");

    private static final Set<String> STOP_WORDS = Set.of(
            "about", "above", "after", "again", "against", "their", "there", "these", "those", "which",
            "while", "where", "would", "could", "should", "using", "based", "under", "between", "through",
            "across", "during", "before", "being", "having", "other", "first", "second", "third", "every",
            "paper", "study", "work", "research", "group", "students", "faculty", "professor", "please",
            "into", "from", "with", "that", "this", "have", "been", "were", "they", "them", "also",
            "more", "most", "some", "such", "than", "then", "very", "when", "what", "your", "ours"
    );

    private static final Set<String> METHOD_CRITIQUE_MARKERS = Set.of(
            "ablation", "baseline", "validation", "cross-validation", "holdout", "calibration", "uncertainty",
            "causal", "metric", "dataset", "split", "leakage", "bias", "drift", "variance", "benchmark",
            "hypothesis", "experiment", "control", "architecture", "evaluation", "error", "subgroup", "shift",
            "robust", "robustness", "generalization", "reproducibility", "precision", "recall", "rmse", "mae",
            "crps", "auroc", "conformal", "bayesian", "quantile", "sensor", "telemetry", "routing", "cohort",
            "confound", "pipeline", "algorithm", "limitation", "tradeoff", "failure", "assumption", "protocol",
            "erosion", "biofouling", "bottleneck", "invariance", "downscaling"
    );

    private final FacultyMaterialRepository materialRepository;
    private final FacultyMaterialReadRepository readRepository;
    private final FacultyGateService gateService;
    private final UserService userService;
    private final GeminiChatModel geminiChatModel;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final AiProviderCascadeService cascadeService;

    public PaperReviewJudgeService(FacultyMaterialRepository materialRepository,
                                   FacultyMaterialReadRepository readRepository,
                                   FacultyGateService gateService,
                                   UserService userService,
                                   GeminiChatModel geminiChatModel,
                                   ObjectMapper objectMapper,
                                   ApplicationEventPublisher eventPublisher) {
        this(
                materialRepository,
                readRepository,
                gateService,
                userService,
                geminiChatModel,
                objectMapper,
                eventPublisher,
                null
        );
    }

    @Autowired
    public PaperReviewJudgeService(FacultyMaterialRepository materialRepository,
                                   FacultyMaterialReadRepository readRepository,
                                   FacultyGateService gateService,
                                   UserService userService,
                                   GeminiChatModel geminiChatModel,
                                   ObjectMapper objectMapper,
                                   ApplicationEventPublisher eventPublisher,
                                   AiProviderCascadeService cascadeService) {
        this.materialRepository = materialRepository;
        this.readRepository = readRepository;
        this.gateService = gateService;
        this.userService = userService;
        this.geminiChatModel = geminiChatModel;
        this.objectMapper = objectMapper;
        this.eventPublisher = eventPublisher;
        this.cascadeService = cascadeService;
    }

    private boolean isLiveLlmAvailable() {
        if (cascadeService != null) {
            return cascadeService.isConfigured();
        }
        return geminiChatModel != null && geminiChatModel.isConfigured();
    }

    @Transactional
    public PaperReviewVerdictDto verifyReview(Long materialId, VerifyPaperReviewRequest request) {
        User me = userService.getCurrentUser();
        FacultyMaterial material = materialRepository.findById(materialId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty material not found"));

        String reviewText = request != null && request.getReviewText() != null
                ? request.getReviewText().trim()
                : "";
        if (reviewText.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Review text is required");
        }

        List<String> outline = FacultyMaterialOutlineUtil.resolveSectionOutline(material);
        List<String> reviewWords = extractWords(reviewText);

        // 1. Anti-Abstract-Copy-Paste & Minimum Substantive Length Check
        if (reviewWords.size() < MIN_REVIEW_WORDS) {
            GateStatusResponse gate = gateService.checkGate(me, material.getFaculty());
            String feedback = "Your review is too brief (" + reviewWords.size()
                    + " words) to verify methodological engagement. Write at least 25 words analyzing the paper's core sections: "
                    + String.join(", ", outline) + ".";
            return new PaperReviewVerdictDto(
                    material.getId(),
                    false,
                    Math.min(25, reviewWords.size()),
                    List.of(),
                    outline,
                    true,
                    feedback,
                    PROVIDER_LOCAL_JUDGE,
                    gate
            );
        }

        CopyPasteAnalysis copyCheck = analyzeAbstractCopyPaste(reviewText, reviewWords, material);
        if (copyCheck.copyPasteDetected()) {
            GateStatusResponse gate = gateService.checkGate(me, material.getFaculty());
            String feedback = "Abstract copy-paste or close paraphrase detected. Please write an original methodological critique addressing the paper's internal sections beyond the shared abstract: "
                    + String.join(", ", outline) + ".";
            int cappedScore = Math.min(35, 16 + copyCheck.distinctMethodCount() * 5);
            return new PaperReviewVerdictDto(
                    material.getId(),
                    false,
                    cappedScore,
                    List.of(),
                    outline,
                    true,
                    feedback,
                    PROVIDER_LOCAL_JUDGE,
                    gate
            );
        }

        // 2. Cross-Check Scoring (Live AI cascade when configured, deterministic section rubric fallback)
        SectionMatchResult deterministicSections = matchSectionsDeterministically(reviewText, outline, material);
        JudgeOutcome outcome = null;

        if (isLiveLlmAvailable()) {
            try {
                outcome = evaluateWithGemini(material, outline, reviewText, deterministicSections);
            } catch (Exception ex) {
                log.warn("Live LLM paper review judge failed for material {}; falling back to deterministic rubric: {}",
                        material.getId(), ex.getMessage());
            }
        }

        if (outcome == null) {
            outcome = evaluateDeterministically(material, outline, reviewText, reviewWords, deterministicSections);
        }

        boolean verified = outcome.comprehensionScore() >= VERIFICATION_THRESHOLD;

        if (verified) {
            upsertVerifiedRead(me, material, reviewText, outcome);
        }

        GateStatusResponse refreshedGate = gateService.checkGate(me, material.getFaculty());
        return new PaperReviewVerdictDto(
                material.getId(),
                verified,
                outcome.comprehensionScore(),
                outcome.matchedSections(),
                outcome.missingSections(),
                false,
                outcome.feedback(),
                outcome.providerUsed(),
                refreshedGate
        );
    }

    private void upsertVerifiedRead(User reader,
                                    FacultyMaterial material,
                                    String reviewText,
                                    JudgeOutcome outcome) {
        Optional<FacultyMaterialRead> existing = readRepository.findByMaterialAndReader(material, reader);
        FacultyMaterialRead record = existing.orElseGet(FacultyMaterialRead::new);
        record.setMaterial(material);
        record.setReader(reader);
        record.setReflectionNote(reviewText);
        record.setComprehensionScore(outcome.comprehensionScore());
        record.setReviewVerified(true);
        record.setMatchedSectionsJson(FacultyMaterialOutlineUtil.toJsonArray(outcome.matchedSections()));
        record.setJudgeFeedback(outcome.feedback());
        record.setJudgeProvider(outcome.providerUsed());
        record.setReadAt(Instant.now());
        readRepository.save(record);

        eventPublisher.publishEvent(new AuditEvent(
                reader,
                "FACULTY_REVIEW_VERIFIED",
                "FacultyMaterial",
                material.getId(),
                material.getTitle() + " (" + outcome.comprehensionScore() + "/100)"
        ));
    }

    private CopyPasteAnalysis analyzeAbstractCopyPaste(String reviewText,
                                                       List<String> reviewWords,
                                                       FacultyMaterial material) {
        String summary = material.getSummary() == null ? "" : material.getSummary();
        List<String> summaryWords = extractWords(summary);

        double fourGramOverlap = computeFourGramOverlap(reviewWords, summaryWords);

        Set<String> reviewTokens = extractContentTokens(reviewText);
        Set<String> summaryTokens = extractContentTokens(summary);
        long overlapTokens = reviewTokens.stream().filter(summaryTokens::contains).count();
        double tokenOverlap = reviewTokens.isEmpty() ? 0.0 : overlapTokens / (double) reviewTokens.size();

        Set<String> deeperVocab = new HashSet<>();
        deeperVocab.addAll(extractContentTokens(material.getContentText()));
        deeperVocab.addAll(extractContentTokens(material.getKeyTakeaways()));
        for (String marker : METHOD_CRITIQUE_MARKERS) {
            deeperVocab.addAll(extractWords(marker));
        }
        deeperVocab.removeAll(summaryTokens);

        int distinctMethodCount = (int) reviewTokens.stream().filter(deeperVocab::contains).count();
        boolean copyDetected = fourGramOverlap >= 0.45
                || (Math.max(fourGramOverlap, tokenOverlap) >= 0.65 && distinctMethodCount < 3);
        return new CopyPasteAnalysis(copyDetected, fourGramOverlap, tokenOverlap, distinctMethodCount);
    }

    private JudgeOutcome evaluateWithGemini(FacultyMaterial material,
                                            List<String> outline,
                                            String reviewText,
                                            SectionMatchResult fallbackSections) throws Exception {
        String systemPrompt = "You are an academic faculty paper-review verifier on InsightNest. "
                + "Cross-check the student's written review against the private full-text digest and section outline of the professor's paper. "
                + "Reward genuine engagement with methodology, validation design, empirical metrics, and concrete limitations; penalize vague flattery. "
                + "Do not use em-dashes. Respond with ONLY valid JSON matching: "
                + "{\"comprehensionScore\": 0-100, \"matchedSections\": [\"...\"], \"missingSections\": [\"...\"], \"feedback\": \"2-3 concise sentences of specific academic feedback\"}.";

        StringBuilder userPrompt = new StringBuilder();
        userPrompt.append("Paper Title: ").append(material.getTitle()).append("\n");
        if (material.getDoi() != null) {
            userPrompt.append("DOI: ").append(material.getDoi()).append("\n");
        }
        userPrompt.append("Section Outline: ").append(String.join(" | ", outline)).append("\n");
        userPrompt.append("Shared Abstract: ").append(truncate(material.getSummary(), 700)).append("\n");
        if (material.getKeyTakeaways() != null && !material.getKeyTakeaways().isBlank()) {
            userPrompt.append("Key Takeaways: ").append(truncate(material.getKeyTakeaways(), 800)).append("\n");
        }
        userPrompt.append("Private Paper Digest: ").append(truncate(material.getContentText(), 3200)).append("\n\n");
        userPrompt.append("Student Review Submission:\n").append(reviewText);

        String raw;
        String providerUsed;
        if (cascadeService != null) {
            AiProviderCascadeService.CascadeOutcome cascadeOut = cascadeService.executeCascade(
                    systemPrompt,
                    userPrompt.toString()
            );
            raw = cascadeOut.text();
            providerUsed = cascadeOut.provider();
        } else {
            raw = geminiChatModel.complete(systemPrompt, userPrompt.toString());
            providerUsed = PROVIDER_GEMINI;
        }
        Matcher matcher = JSON_BLOCK.matcher(raw);
        if (!matcher.find()) {
            throw new LlmException("LLM review verdict did not contain JSON object");
        }
        JsonNode node = objectMapper.readTree(matcher.group());
        int score = clamp(node.path("comprehensionScore").asInt(-1), 0, 100);
        if (!node.has("comprehensionScore")) {
            throw new LlmException("LLM review verdict missing comprehensionScore");
        }
        List<String> matched = readStringList(node.path("matchedSections"), fallbackSections.matched());
        List<String> missing = readStringList(node.path("missingSections"), fallbackSections.missing());
        String feedback = node.path("feedback").asText("").replace("—", "-").trim();
        if (feedback.isBlank()) {
            throw new LlmException("LLM review verdict missing feedback");
        }
        return new JudgeOutcome(score, matched, missing, feedback, providerUsed);
    }

    private JudgeOutcome evaluateDeterministically(FacultyMaterial material,
                                                   List<String> outline,
                                                   String reviewText,
                                                   List<String> reviewWords,
                                                   SectionMatchResult sections) {
        String lowerReview = reviewText.toLowerCase(Locale.ROOT);
        Set<String> reviewTokens = extractContentTokens(reviewText);

        Set<String> paperDomainTokens = new LinkedHashSet<>();
        paperDomainTokens.addAll(extractContentTokens(material.getTitle()));
        paperDomainTokens.addAll(extractContentTokens(material.getContentText()));
        paperDomainTokens.addAll(extractContentTokens(material.getKeyTakeaways()));

        List<String> matchedDomainTerms = reviewTokens.stream()
                .filter(paperDomainTokens::contains)
                .toList();

        List<String> matchedMethodMarkers = METHOD_CRITIQUE_MARKERS.stream()
                .filter(lowerReview::contains)
                .toList();

        double sectionRatio = outline.isEmpty()
                ? 0.5
                : sections.matched().size() / (double) outline.size();

        int rawScore = 26
                + (int) Math.round(sectionRatio * 34.0)
                + Math.min(24, matchedDomainTerms.size() * 3)
                + Math.min(12, matchedMethodMarkers.size() * 3)
                + (reviewWords.size() >= 45 ? 4 : 0);

        if (matchedDomainTerms.size() <= 1 && matchedMethodMarkers.size() <= 1) {
            rawScore = Math.min(rawScore, 44);
        }

        int score = clamp(rawScore, 0, 100);
        StringBuilder fb = new StringBuilder();
        if (score >= VERIFICATION_THRESHOLD) {
            fb.append("Verified review (").append(score).append("/100): strong synthesis covering ")
                    .append(sections.matched().size()).append("/").append(outline.size())
                    .append(" paper sections");
            if (!matchedMethodMarkers.isEmpty()) {
                fb.append(", with clear methodological critique around ")
                        .append(String.join(", ", matchedMethodMarkers.subList(0, Math.min(3, matchedMethodMarkers.size()))));
            }
            fb.append(".");
            if (!sections.missing().isEmpty()) {
                fb.append(" For an even stronger AI Viva, also reflect on: ")
                        .append(String.join(", ", sections.missing().subList(0, Math.min(2, sections.missing().size()))))
                        .append(".");
            }
        } else {
            fb.append("Review not yet verified (").append(score).append("/100). ")
                    .append("Engage directly with specific baselines, validation splits, empirical metrics, and limitations from the paper. ")
                    .append("Sections still missing: ")
                    .append(sections.missing().isEmpty() ? String.join(", ", outline) : String.join(", ", sections.missing()))
                    .append(".");
        }

        return new JudgeOutcome(
                score,
                sections.matched(),
                sections.missing(),
                fb.toString(),
                PROVIDER_LOCAL_JUDGE
        );
    }

    private SectionMatchResult matchSectionsDeterministically(String reviewText,
                                                              List<String> outline,
                                                              FacultyMaterial material) {
        String lowerReview = reviewText.toLowerCase(Locale.ROOT);
        Set<String> reviewTokens = extractContentTokens(reviewText);
        List<String> matched = new ArrayList<>();
        List<String> missing = new ArrayList<>();

        String[] paragraphs = material.getContentText() != null
                ? material.getContentText().split("\\r?\\n\\s*\\r?\\n")
                : new String[0];

        for (int idx = 0; idx < outline.size(); idx++) {
            String heading = outline.get(idx);
            String lowerHeading = heading.toLowerCase(Locale.ROOT);
            Set<String> headingTokens = extractContentTokens(heading);
            // Strip generic section words so specific heading words count strongly
            Set<String> specificHeadingWords = headingTokens.stream()
                    .filter(t -> !Set.of("section", "introduction", "methodology", "methods", "results", "discussion", "conclusion", "conclusions").contains(t))
                    .collect(java.util.stream.Collectors.toSet());

            boolean hitSpecificWord = specificHeadingWords.stream().anyMatch(reviewTokens::contains);
            int cueHits = countSectionCueHits(lowerHeading, lowerReview);

            boolean paragraphOverlap = false;
            if (paragraphs.length > 0) {
                int pIdx = Math.min(idx, paragraphs.length - 1);
                Set<String> paraTokens = extractContentTokens(paragraphs[pIdx]);
                long shared = reviewTokens.stream().filter(paraTokens::contains).count();
                paragraphOverlap = shared >= 3;
            }

            if (hitSpecificWord || cueHits >= 2 || (cueHits >= 1 && paragraphOverlap)) {
                matched.add(heading);
            } else {
                missing.add(heading);
            }
        }

        return new SectionMatchResult(matched, missing);
    }

    private int countSectionCueHits(String lowerHeading, String lowerReview) {
        List<String> cues;
        if (lowerHeading.contains("intro") || lowerHeading.contains("background") || lowerHeading.contains("framing") || lowerHeading.contains("related") || lowerHeading.contains("foundational")) {
            cues = List.of("problem", "motivation", "assumption", "gap", "challenge", "prior", "existing", "shift", "sparse", "context", "deploy");
        } else if (lowerHeading.contains("method") || lowerHeading.contains("architect") || lowerHeading.contains("model") || lowerHeading.contains("pipeline") || lowerHeading.contains("routing") || lowerHeading.contains("design") || lowerHeading.contains("diagnostic")) {
            cues = List.of("method", "model", "architecture", "pipeline", "routing", "algorithm", "calibration", "bottleneck", "bayesian", "quantile", "ensemble", "baseline", "muskingum", "dirichlet", "physics", "hybrid");
        } else if (lowerHeading.contains("experiment") || lowerHeading.contains("setup") || lowerHeading.contains("split") || lowerHeading.contains("validation") || lowerHeading.contains("data") || lowerHeading.contains("integrity")) {
            cues = List.of("split", "validation", "holdout", "cross-validation", "forward", "dataset", "telemetry", "sensor", "benchmark", "seed", "leakage", "station", "gauge", "hash");
        } else if (lowerHeading.contains("result") || lowerHeading.contains("evaluat") || lowerHeading.contains("error") || lowerHeading.contains("ablation") || lowerHeading.contains("empirical") || lowerHeading.contains("reproduc")) {
            cues = List.of("result", "error", "rmse", "mae", "crps", "auroc", "accuracy", "recall", "reduction", "uptime", "ablation", "baseline", "outperform", "reproduc", "performance");
        } else if (lowerHeading.contains("limit") || lowerHeading.contains("discussion") || lowerHeading.contains("future") || lowerHeading.contains("threat") || lowerHeading.contains("challenge") || lowerHeading.contains("collaborat") || lowerHeading.contains("supervis")) {
            cues = List.of("limitation", "erosion", "cloud", "drift", "leakage", "cost", "noise", "failure", "future", "mitigat", "bias", "scour", "biofouling", "dropout", "tradeoff", "constraint", "radar", "hypothesis");
        } else {
            cues = List.of("method", "baseline", "validation", "limitation", "metric", "experiment");
        }
        int hits = 0;
        for (String cue : cues) {
            if (lowerReview.contains(cue)) {
                hits++;
            }
        }
        return hits;
    }

    private double computeFourGramOverlap(List<String> reviewWords, List<String> summaryWords) {
        if (reviewWords.size() < 4 || summaryWords.size() < 4) {
            return 0.0;
        }
        Set<String> summaryNgrams = new HashSet<>();
        for (int i = 0; i <= summaryWords.size() - 4; i++) {
            summaryNgrams.add(summaryWords.get(i) + " " + summaryWords.get(i + 1) + " "
                    + summaryWords.get(i + 2) + " " + summaryWords.get(i + 3));
        }
        int total = reviewWords.size() - 3;
        int matched = 0;
        for (int i = 0; i <= reviewWords.size() - 4; i++) {
            String gram = reviewWords.get(i) + " " + reviewWords.get(i + 1) + " "
                    + reviewWords.get(i + 2) + " " + reviewWords.get(i + 3);
            if (summaryNgrams.contains(gram)) {
                matched++;
            }
        }
        return matched / (double) total;
    }

    private List<String> extractWords(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        List<String> words = new ArrayList<>();
        Matcher m = WORD_TOKEN.matcher(text.toLowerCase(Locale.ROOT));
        while (m.find()) {
            words.add(m.group());
        }
        return words;
    }

    private Set<String> extractContentTokens(String text) {
        if (text == null || text.isBlank()) {
            return Set.of();
        }
        Set<String> tokens = new LinkedHashSet<>();
        Matcher m = WORD_TOKEN.matcher(text.toLowerCase(Locale.ROOT));
        while (m.find()) {
            String w = m.group();
            if (w.length() >= 4 && !STOP_WORDS.contains(w)) {
                tokens.add(w);
            }
        }
        return tokens;
    }

    private List<String> readStringList(JsonNode arrayNode, List<String> fallback) {
        if (arrayNode == null || !arrayNode.isArray()) {
            return fallback;
        }
        List<String> list = new ArrayList<>();
        for (JsonNode item : arrayNode) {
            String s = item.asText("").trim();
            if (!s.isEmpty()) {
                list.add(s);
            }
        }
        return list;
    }

    private String truncate(String text, int maxLen) {
        if (text == null) return "";
        if (text.length() <= maxLen) return text;
        return text.substring(0, maxLen) + "...";
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private record CopyPasteAnalysis(
            boolean copyPasteDetected,
            double fourGramOverlap,
            double tokenOverlap,
            int distinctMethodCount
    ) {}

    private record SectionMatchResult(List<String> matched, List<String> missing) {}

    private record JudgeOutcome(
            int comprehensionScore,
            List<String> matchedSections,
            List<String> missingSections,
            String feedback,
            String providerUsed
    ) {}
}

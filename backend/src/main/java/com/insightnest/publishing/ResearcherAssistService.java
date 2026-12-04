package com.insightnest.publishing;

import com.insightnest.admin.ai.AiProviderCascadeService;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.discovery.ClassicalMlSearchEngine;
import com.insightnest.exception.ApiException;
import com.insightnest.publishing.dto.AssistMode;
import com.insightnest.publishing.dto.ResearcherAssistRequest;
import com.insightnest.publishing.dto.ResearcherAssistResponse;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Researcher Publishing Toolkit supporting Abstract Audit, Cover Letter Generation,
 * Mock Reviewer Critique, and Alternative Titles & Keywords.
 * Uses GeminiChatModel when configured, with a rich deterministic academic engine fallback.
 */
@Service
public class ResearcherAssistService {

    private static final Logger log = LoggerFactory.getLogger(ResearcherAssistService.class);
    private static final Pattern NUMBER_PATTERN = Pattern.compile("\\b\\d+(?:\\.\\d+)?%?\\b");
    private static final Pattern SENTENCE_SPLIT = Pattern.compile("[.!?]+\\s*");

    private final GeminiChatModel geminiChatModel;
    private final ClassicalMlSearchEngine searchEngine;
    private final UserService userService;
    private final AiProviderCascadeService cascadeService;

    public ResearcherAssistService(
            GeminiChatModel geminiChatModel,
            ClassicalMlSearchEngine searchEngine,
            UserService userService
    ) {
        this(geminiChatModel, searchEngine, userService, null);
    }

    @Autowired
    public ResearcherAssistService(
            GeminiChatModel geminiChatModel,
            ClassicalMlSearchEngine searchEngine,
            UserService userService,
            AiProviderCascadeService cascadeService
    ) {
        this.geminiChatModel = geminiChatModel;
        this.searchEngine = searchEngine;
        this.userService = userService;
        this.cascadeService = cascadeService;
    }

    private boolean isLiveLlmAvailable() {
        if (cascadeService != null) {
            return cascadeService.isConfigured();
        }
        return geminiChatModel != null && geminiChatModel.isConfigured();
    }

    public ResearcherAssistResponse assist(ResearcherAssistRequest req) {
        var currentUserOpt = userService.findCurrentUser();
        boolean authenticated = currentUserOpt.isPresent();
        String authorName = currentUserOpt.map(User::getFullName).filter(n -> !n.isBlank()).orElse("Corresponding Author");
        if (req == null || req.mode() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Assist mode is required");
        }
        String title = safe(req.title());
        String abstractText = safe(req.abstractText());
        String venueName = safe(req.venueName());
        String notes = safe(req.notes());

        if (title.isEmpty() && abstractText.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please provide a manuscript title or abstract.");
        }

        List<String> extractedKeywords = searchEngine.extractTopKeywords(title + " " + abstractText + " " + notes, 8);
        List<String> suggestedKeywords = formatKeywords(extractedKeywords);
        List<String> defaultChecklist = buildChecklistForMode(req.mode(), venueName);

        if (authenticated && isLiveLlmAvailable()) {
            try {
                String systemPrompt = buildSystemPrompt(req.mode());
                String userPrompt = buildUserPrompt(req.mode(), title, abstractText, venueName, notes, authorName);
                String completion;
                String providerLabel;
                if (cascadeService != null) {
                    AiProviderCascadeService.CascadeOutcome out = cascadeService.executeCascade(systemPrompt, userPrompt);
                    completion = out.text();
                    providerLabel = out.provider();
                } else {
                    completion = geminiChatModel.complete(systemPrompt, userPrompt);
                    providerLabel = "gemini";
                }
                if (completion != null && !completion.isBlank()) {
                    return new ResearcherAssistResponse(
                            req.mode(),
                            providerLabel,
                            completion.trim(),
                            defaultChecklist,
                            suggestedKeywords
                    );
                }
            } catch (Exception ex) {
                log.warn("Live LLM assist call failed for mode {}; using deterministic academic fallback: {}",
                        req.mode(), ex.getMessage());
            }
        }

        String deterministicMarkdown = switch (req.mode()) {
            case ABSTRACT_AUDIT -> buildAbstractAudit(title, abstractText, venueName, suggestedKeywords);
            case COVER_LETTER -> buildCoverLetter(title, abstractText, venueName, notes, authorName, suggestedKeywords);
            case REVIEWER_CRITIQUE -> buildReviewerCritique(title, abstractText, venueName, notes, suggestedKeywords);
            case KEYWORDS_AND_TITLES -> buildKeywordsAndTitles(title, abstractText, venueName, suggestedKeywords);
        };

        return new ResearcherAssistResponse(
                req.mode(),
                "deterministic-academic-toolkit",
                deterministicMarkdown,
                defaultChecklist,
                suggestedKeywords
        );
    }

    private String buildSystemPrompt(AssistMode mode) {
        return switch (mode) {
            case ABSTRACT_AUDIT ->
                    "You are a senior academic journal editor. Audit the provided manuscript title and abstract for structure (Context, Gap, Method, Quantitative Results, Impact), word count, clarity, and publication readiness. Return crisp, actionable Markdown.";
            case COVER_LETTER ->
                    "You are an experienced principal investigator drafting a formal, concise, persuasive submission cover letter to an academic journal Editor-in-Chief or conference Program Chair. Return publication-ready Markdown.";
            case REVIEWER_CRITIQUE ->
                    "You are a constructive yet rigorous peer reviewer (Reviewer #2) at a top Q1/A* venue. Provide structured Markdown covering Summary, Strengths, Major Concerns, Minor Comments, and a Rebuttal Preparation Plan.";
            case KEYWORDS_AND_TITLES ->
                    "You are an academic indexing specialist and editorial advisor. Propose 5 distinct high-impact manuscript title alternatives (method-led, finding-led, empirical, concise, question-led) and explain primary vs secondary indexing keywords in clean Markdown.";
        };
    }

    private String buildUserPrompt(
            AssistMode mode,
            String title,
            String abstractText,
            String venueName,
            String notes,
            String authorName
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append("Task: ").append(mode.name()).append('\n');
        sb.append("Corresponding Author: ").append(authorName).append('\n');
        if (!venueName.isEmpty()) sb.append("Target Venue: ").append(venueName).append('\n');
        if (!title.isEmpty()) sb.append("Manuscript Title: ").append(title).append('\n');
        if (!abstractText.isEmpty()) sb.append("Abstract:\n").append(abstractText).append('\n');
        if (!notes.isEmpty()) sb.append("Additional Author Notes:\n").append(notes).append('\n');
        return sb.toString();
    }

    private String buildAbstractAudit(String title, String abstractText, String venueName, List<String> keywords) {
        String[] words = abstractText.isBlank() ? new String[0] : abstractText.trim().split("\\s+");
        int wordCount = words.length;
        String[] sentences = abstractText.isBlank() ? new String[0] : SENTENCE_SPLIT.split(abstractText.trim());
        int sentenceCount = Math.max(1, sentences.length);
        double avgWordsPerSentence = wordCount == 0 ? 0.0 : (double) wordCount / sentenceCount;

        String lower = abstractText.toLowerCase(Locale.ROOT);
        boolean hasGap = containsAny(lower, "however", "challenge", "limitation", "gap", "remains", "lack", "bottleneck", "despite");
        boolean hasMethod = containsAny(lower, "propose", "introduce", "develop", "design", "framework", "algorithm", "model", "evaluate", "pipeline");
        boolean hasQuant = NUMBER_PATTERN.matcher(abstractText).find();
        boolean hasImpact = containsAny(lower, "demonstrate", "outperform", "improve", "reduce", "enable", "implication", "impact", "significant");

        String lengthVerdict = wordCount < 100
                ? "Too brief (" + wordCount + " words) — expand with concrete methodology and quantitative findings (target 150–250 words)."
                : wordCount > 280
                ? "Over typical limit (" + wordCount + " words) — trim background phrasing to fit standard 200–250 word journal caps."
                : "Well-proportioned (" + wordCount + " words) — sits squarely inside standard 150–250 word editorial limits.";

        String readabilityNote = avgWordsPerSentence > 26
                ? String.format(Locale.ROOT, "Average sentence length is %.1f words — split dense sentences so reviewers grasp each claim on first read.", avgWordsPerSentence)
                : String.format(Locale.ROOT, "Crisp cadence (%.1f words/sentence across %d sentences).", avgWordsPerSentence, sentenceCount);

        String target = venueName.isEmpty() ? "top-tier peer-reviewed venues" : venueName;
        String kwStr = keywords.isEmpty() ? "domain-specific terms" : String.join(", ", keywords);

        return """
                ## Abstract & Keyword Readiness Audit
                **Target Venue:** %s
                **Manuscript:** %s

                ### 1. Length & Readability Diagnostics
                - **Word Count:** %s
                - **Sentence Cadence:** %s
                - **Detected Indexing Signals:** %s

                ### 2. Five-Part Academic Structure Check
                - **Problem Gap / Motivation:** %s
                - **Proposed Methodology:** %s
                - **Quantitative Evidence:** %s
                - **Significance / Impact Statement:** %s

                ### 3. Actionable Editorial Improvements
                1. **Front-load the contribution in sentence 2:** State explicitly what existing methods fail to solve before introducing your approach.
                2. **Anchor with a headline metric:** Include exact dataset scale, percentage gain over the strongest baseline, or confidence interval.
                3. **Mirror venue vocabulary:** Align opening and closing terms with %s's aims & scope (%s).
                4. **Avoid vague endings:** Replace "we discuss implications" with one concrete takeaway for practitioners or researchers.
                """.formatted(
                target,
                title.isEmpty() ? "(Untitled Draft)" : title,
                lengthVerdict,
                readabilityNote,
                kwStr,
                hasGap ? "Present — problem tension is signaled." : "Missing — add an explicit 'However, existing approaches...' sentence.",
                hasMethod ? "Present — methodological mechanism is described." : "Weak — name the core algorithm, experimental design, or analytical framework explicitly.",
                hasQuant ? "Present — numerical metrics detected." : "Missing — insert concrete sample sizes, accuracy/error deltas, or p-values.",
                hasImpact ? "Present — outcome significance is communicated." : "Weak — close with a sharp sentence explaining why this result matters.",
                target,
                kwStr
        );
    }

    private String buildCoverLetter(
            String title,
            String abstractText,
            String venueName,
            String notes,
            String authorName,
            List<String> keywords
    ) {
        String venue = venueName.isEmpty() ? "[Target Journal / Conference Name]" : venueName;
        String safeTitle = title.isEmpty() ? "[Manuscript Title]" : title;
        String firstSentence = extractLeadSummary(abstractText);
        String kwLine = keywords.isEmpty() ? "interdisciplinary methodology" : String.join(", ", keywords.stream().limit(5).toList());
        String extraNote = notes.isEmpty() ? "" : "\nAdditionally, " + notes + "\n";

        return """
                ## Submission Cover Letter Draft

                **Date:** %s
                **To:** Editor-in-Chief / Program Committee, *%s*

                Dear Editor-in-Chief and Editorial Board,

                We are pleased to submit our original research manuscript entitled **"%s"** for consideration for publication in *%s*.

                ### Contribution & Relevance to %s
                %s

                This work directly advances core themes of *%s* — specifically **%s** — by combining rigorous methodological design with transparent, reproducible empirical validation.%s
                ### Editorial Declarations
                - **Originality:** This manuscript is original, has not been published elsewhere, and is not currently under review at any other journal or conference.
                - **Authorship & Approval:** All authors have reviewed and approved the submitted manuscript and agree to its submission to *%s*.
                - **Ethics & Conflicts of Interest:** All relevant ethical/IRB approvals and funding disclosures are documented in the manuscript; the authors declare no competing financial or personal interests.
                - **Data & Code Availability:** Replication materials and documentation are prepared for peer review and archival deposit upon acceptance.

                Thank you for your time and editorial consideration. We look forward to the reviewers' feedback.

                Sincerely,
                **%s**
                Corresponding Author
                """.formatted(
                LocalDate.now(),
                venue,
                safeTitle,
                venue,
                venue,
                firstSentence,
                venue,
                kwLine,
                extraNote,
                venue,
                authorName
        );
    }

    private String buildReviewerCritique(
            String title,
            String abstractText,
            String venueName,
            String notes,
            List<String> keywords
    ) {
        String target = venueName.isEmpty() ? "a Q1 journal / A* conference" : venueName;
        String safeTitle = title.isEmpty() ? "this manuscript" : "\"" + title + "\"";
        boolean hasNumbers = NUMBER_PATTERN.matcher(abstractText).find();
        String kwText = keywords.isEmpty() ? "the target domain" : String.join(", ", keywords.stream().limit(4).toList());

        return """
                ## Simulated Peer-Review Critique (Reviewer #2)
                **Evaluated For:** %s
                **Manuscript:** %s

                ### Summary of Contribution
                The authors address a timely problem centered on **%s**. The framing is relevant to readers of %s, and the stated direction has clear potential if empirical rigor and scope boundaries are tightened before submission.

                ### Key Strengths
                - **Problem Relevance:** Tackles a recognizable bottleneck in %s with clear practical and scholarly motivation.
                - **Focused Scope:** The core terminology maps cleanly to reviewer expectations in %s.

                ### Major Concerns to Address Before Submission
                1. **Baseline & Comparative Rigor:** Reviewers will immediately ask how your method compares against the strongest recent 2025–2026 baselines under identical compute/data budgets. Include an explicit comparison table and ablation study.
                2. **Quantitative Proof & Statistical Significance:** %s
                3. **Generalization & Threats to Validity:** Clarify boundary conditions — where does the proposed approach fail, degrade, or require domain recalibration? Add a dedicated Limitations section.
                4. **Reproducibility & Artifact Readiness:** Specify hyperparameter sweeps, random seeds, dataset splits, and link an anonymized replication package.

                ### Minor Editorial Notes
                - Ensure all abbreviations are expanded on first mention in both the abstract and Section 1.
                - Add a concise visual architecture/workflow overview figure on page 1 or 2 so busy reviewers grasp the pipeline in 30 seconds.%s

                ### Rebuttal Preparation Checklist
                - Pre-run 1–2 sensitivity ablations now so you can respond to reviewer requests within a 1-week rebuttal window.
                - Draft a crisp 3-bullet "Delta Over Prior Work" table for the Introduction.
                """.formatted(
                target,
                safeTitle,
                kwText,
                target,
                kwText,
                target,
                hasNumbers
                        ? "Quantitative metrics appear in the abstract, which is positive; ensure every headline number reports variance/confidence intervals and statistical significance tests."
                        : "No quantitative headline metrics appear in the abstract yet. Without concrete numbers (e.g., error reduction, sample size N, effect size), desk-rejection risk is elevated.",
                notes.isEmpty() ? "" : "\n- **Author Note Review:** Address your note (\"" + notes + "\") proactively inside the Methodology or Ethics subsection."
        );
    }

    private String buildKeywordsAndTitles(String title, String abstractText, String venueName, List<String> keywords) {
        String coreTopic = keywords.isEmpty()
                ? (title.isEmpty() ? "Applied Academic Research" : title)
                : String.join(" ", keywords.stream().limit(3).toList());
        String leadKw = keywords.isEmpty() ? "Computational Methods" : keywords.get(0);
        String secondKw = keywords.size() > 1 ? keywords.get(1) : "Empirical Evaluation";
        String thirdKw = keywords.size() > 2 ? keywords.get(2) : "Scalable Systems";
        String target = venueName.isEmpty() ? "high-impact venues" : venueName;

        return """
                ## Alternative Scholarly Titles & Indexing Strategy
                **Current Working Title:** %s
                **Optimized For:** %s

                ### 5 High-Impact Title Alternatives
                1. **Method-First (Conference Ready):** *%s: A Principled Framework for %s and %s*
                2. **Finding-Led (Journal Flagship):** *Advancing %s via %s: Empirical Evidence and Generalization Bounds*
                3. **Concise & Memorable:** *Scalable %s for %s*
                4. **Benchmark / Systems Angle:** *Systematic Evaluation of %s in %s: Trade-offs, Baselines, and Open Artifacts*
                5. **Question-Led (Interdisciplinary / Policy):** *How Does %s Reshape %s? A Multi-Site Study*

                ### Recommended Indexing Keywords
                - **Primary Subject Keywords:** %s
                - **Secondary Methodological Keywords:** %s

                ### Search & Reviewer-Matching Tips
                - Place your 2 highest-signal domain phrases in the **first 8 words** of the title — both automated reviewer assignment systems (OpenReview/TPMS) and bibliographic databases weight title prefixes heavily.
                - Avoid repeating exact title words verbatim in the keyword field when synonyms or standard taxonomy terms (ACM CCS / MeSH) broaden discoverability.
                """.formatted(
                title.isEmpty() ? "(None provided)" : title,
                target,
                capitalize(leadKw),
                capitalize(secondKw),
                capitalize(thirdKw),
                capitalize(secondKw),
                capitalize(leadKw),
                capitalize(coreTopic),
                capitalize(thirdKw),
                capitalize(leadKw),
                capitalize(secondKw),
                capitalize(leadKw),
                capitalize(secondKw),
                keywords.isEmpty() ? "Machine Learning, Empirical Study, Methodology" : String.join(" · ", keywords.stream().limit(4).toList()),
                keywords.size() > 4 ? String.join(" · ", keywords.subList(4, keywords.size())) : "Reproducibility · Open Science · Benchmarking · Quantitative Analysis"
        );
    }

    private List<String> buildChecklistForMode(AssistMode mode, String venueName) {
        String venue = venueName.isEmpty() ? "target venue" : venueName;
        return switch (mode) {
            case ABSTRACT_AUDIT -> List.of(
                    "Confirm abstract falls within " + venue + " word cap (typically 150–250 words)",
                    "Verify explicit problem gap, method name, and at least one quantitative result appear",
                    "Remove unexplained acronyms and citation keys from the abstract"
            );
            case COVER_LETTER -> List.of(
                    "Insert exact Editor-in-Chief or Track Chair name from " + venue + " masthead",
                    "Confirm corresponding author institution, email, and ORCID",
                    "Verify originality, ethics/IRB, and conflict-of-interest declarations match manuscript"
            );
            case REVIEWER_CRITIQUE -> List.of(
                    "Add error bars / significance tests to every primary comparison table",
                    "Include a concise Limitations & Threats to Validity subsection",
                    "Prepare anonymized code/data link for peer verification"
            );
            case KEYWORDS_AND_TITLES -> List.of(
                    "Front-load primary domain keywords in the first 8 words of the title",
                    "Choose 5–6 non-redundant indexing keywords aligned with ACM CCS / MeSH / IEEE taxonomy",
                    "Verify title tone matches " + venue + " recent accepted papers"
            );
        };
    }

    private List<String> formatKeywords(List<String> raw) {
        List<String> formatted = new ArrayList<>();
        for (String kw : raw) {
            if (kw == null || kw.isBlank()) continue;
            formatted.add(capitalize(kw));
        }
        if (formatted.isEmpty()) {
            return List.of("Academic Research", "Empirical Validation", "Methodology", "Reproducibility");
        }
        return formatted;
    }

    private String extractLeadSummary(String abstractText) {
        if (abstractText.isBlank()) {
            return "Our manuscript presents a systematic investigation addressing an open challenge in the field with reproducible methodology and clear empirical findings.";
        }
        String trimmed = abstractText.trim();
        return trimmed.length() <= 380 ? trimmed : trimmed.substring(0, 377).trim() + "...";
    }

    private boolean containsAny(String haystack, String... needles) {
        for (String n : needles) {
            if (haystack.contains(n)) return true;
        }
        return false;
    }

    private String capitalize(String s) {
        if (s == null || s.isBlank()) return "";
        if (s.length() <= 3) return s.toUpperCase(Locale.ROOT);
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private String safe(String s) {
        return s == null ? "" : s.trim();
    }
}

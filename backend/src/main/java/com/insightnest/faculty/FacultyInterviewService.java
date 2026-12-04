package com.insightnest.faculty;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.admin.ai.AiProviderCascadeService;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.LlmException;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.InterviewReplyRequest;
import com.insightnest.faculty.dto.InterviewSessionResponse;
import com.insightnest.faculty.dto.StartInterviewRequest;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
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
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class FacultyInterviewService {

    private static final Logger log = LoggerFactory.getLogger(FacultyInterviewService.class);

    private static final String PROVIDER_GEMINI = "gemini";
    private static final String PROVIDER_LOCAL = "local-simulator";

    private static final Set<String> STOP_WORDS = Set.of(
            "about", "above", "after", "again", "against", "their", "there", "these", "those", "which",
            "while", "where", "would", "could", "should", "using", "based", "under", "between", "through",
            "across", "during", "before", "being", "having", "other", "first", "second", "third", "every",
            "paper", "study", "work", "research", "group", "students", "faculty", "professor", "please"
    );

    private static final Set<String> TECHNICAL_MARKERS = Set.of(
            "ablation", "baseline", "validation", "cross-validation", "calibration", "uncertainty", "causal",
            "metric", "dataset", "split", "leakage", "bias", "drift", "variance", "benchmark", "hypothesis",
            "experiment", "control", "architecture", "model", "evaluation", "error", "subgroup", "shift",
            "robust", "robustness", "generalization", "reproducibility", "precision", "recall", "rmse",
            "auroc", "conformal", "bayesian", "sensor", "cohort", "confound", "pipeline", "algorithm",
            "limitation", "tradeoff", "trade-off", "failure", "assumption", "protocol", "latency", "noise"
    );

    private static final Pattern JSON_BLOCK = Pattern.compile("\\{[\\s\\S]*\\}");

    private final FacultyInterviewSessionRepository sessionRepository;
    private final FacultyInterviewTurnRepository turnRepository;
    private final FacultyMaterialRepository materialRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final FacultyGateService gateService;
    private final UserService userService;
    private final GeminiChatModel geminiChatModel;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventPublisher;
    private final AiProviderCascadeService cascadeService;

    public FacultyInterviewService(FacultyInterviewSessionRepository sessionRepository,
                                   FacultyInterviewTurnRepository turnRepository,
                                   FacultyMaterialRepository materialRepository,
                                   FacultyProfileRepository facultyProfileRepository,
                                   ResearchProjectRepository researchProjectRepository,
                                   FacultyGateService gateService,
                                   UserService userService,
                                   GeminiChatModel geminiChatModel,
                                   ObjectMapper objectMapper,
                                   ApplicationEventPublisher eventPublisher) {
        this(
                sessionRepository,
                turnRepository,
                materialRepository,
                facultyProfileRepository,
                researchProjectRepository,
                gateService,
                userService,
                geminiChatModel,
                objectMapper,
                eventPublisher,
                null
        );
    }

    @Autowired
    public FacultyInterviewService(FacultyInterviewSessionRepository sessionRepository,
                                   FacultyInterviewTurnRepository turnRepository,
                                   FacultyMaterialRepository materialRepository,
                                   FacultyProfileRepository facultyProfileRepository,
                                   ResearchProjectRepository researchProjectRepository,
                                   FacultyGateService gateService,
                                   UserService userService,
                                   GeminiChatModel geminiChatModel,
                                   ObjectMapper objectMapper,
                                   ApplicationEventPublisher eventPublisher,
                                   AiProviderCascadeService cascadeService) {
        this.sessionRepository = sessionRepository;
        this.turnRepository = turnRepository;
        this.materialRepository = materialRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.gateService = gateService;
        this.userService = userService;
        this.geminiChatModel = geminiChatModel;
        this.objectMapper = objectMapper;
        this.eventPublisher = eventPublisher;
        this.cascadeService = cascadeService;
    }

    private record LiveCompletion(String text, String provider) {}

    private boolean isLiveLlmAvailable() {
        if (cascadeService != null) {
            return cascadeService.isConfigured();
        }
        return geminiChatModel != null && geminiChatModel.isConfigured();
    }

    private LiveCompletion completeLiveChat(String systemPrompt, List<GeminiChatModel.ChatTurn> turns) {
        if (cascadeService != null) {
            AiProviderCascadeService.CascadeOutcome out = cascadeService.executeCascadeChat(systemPrompt, turns);
            return new LiveCompletion(out.text(), out.provider());
        }
        return new LiveCompletion(geminiChatModel.completeChat(systemPrompt, turns), PROVIDER_GEMINI);
    }

    private LiveCompletion completeLiveSingle(String systemPrompt, String userPrompt) {
        if (cascadeService != null) {
            AiProviderCascadeService.CascadeOutcome out = cascadeService.executeCascade(systemPrompt, userPrompt);
            return new LiveCompletion(out.text(), out.provider());
        }
        return new LiveCompletion(geminiChatModel.complete(systemPrompt, userPrompt), PROVIDER_GEMINI);
    }

    @Transactional
    public InterviewSessionResponse startInterview(Long facultyId, StartInterviewRequest request) {
        User candidate = userService.getCurrentUser();
        User faculty = gateService.resolveActiveFaculty(facultyId);

        String topicFocus = request != null && request.getTopicFocus() != null && !request.getTopicFocus().isBlank()
                ? request.getTopicFocus().trim()
                : null;

        FacultyContext ctx = loadFacultyContext(faculty);
        String systemPrompt = buildPersonaSystemPrompt(ctx, candidate, topicFocus);

        String openingMessage;
        String provider;
        if (isLiveLlmAvailable()) {
            try {
                String openerPrompt = "Begin the screening interview with prospective researcher "
                        + candidate.getFullName() + "."
                        + (topicFocus != null ? " They chose to focus on: \"" + topicFocus + "\"." : "")
                        + " Greet them briefly in character, reference one concrete finding or methodology from your uploaded works, and ask your first focused screening question.";
                LiveCompletion live = completeLiveChat(
                        systemPrompt,
                        List.of(new GeminiChatModel.ChatTurn("user", openerPrompt))
                );
                openingMessage = live.text();
                provider = live.provider();
            } catch (RuntimeException ex) {
                log.warn("Live LLM startInterview failed for faculty {}; falling back to local simulator: {}",
                        faculty.getId(), ex.getMessage());
                openingMessage = generateLocalOpening(ctx, candidate, topicFocus);
                provider = PROVIDER_LOCAL;
            }
        } else {
            openingMessage = generateLocalOpening(ctx, candidate, topicFocus);
            provider = PROVIDER_LOCAL;
        }

        FacultyInterviewSession session = new FacultyInterviewSession();
        session.setCandidate(candidate);
        session.setFaculty(faculty);
        session.setStatus(InterviewSessionStatus.ACTIVE);
        session.setProvider(provider);
        session.setTopicFocus(topicFocus);
        session = sessionRepository.save(session);

        FacultyInterviewTurn openingTurn = new FacultyInterviewTurn();
        openingTurn.setSession(session);
        openingTurn.setTurnIndex(0);
        openingTurn.setSpeaker(InterviewSpeaker.FACULTY_AI);
        openingTurn.setMessage(openingMessage);
        openingTurn = turnRepository.save(openingTurn);

        eventPublisher.publishEvent(new AuditEvent(
                candidate,
                "FACULTY_INTERVIEW_STARTED",
                "FacultyInterviewSession",
                session.getId(),
                faculty.getFullName() + " (" + provider + ")"
        ));

        return InterviewSessionResponse.from(
                session,
                ctx.profile != null ? ctx.profile.getDepartment() : null,
                List.of(openingTurn)
        );
    }

    @Transactional
    public InterviewSessionResponse reply(Long sessionId, InterviewReplyRequest request) {
        User candidate = userService.getCurrentUser();
        FacultyInterviewSession session = loadOwnedSession(sessionId, candidate);

        if (session.getStatus() != InterviewSessionStatus.ACTIVE) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "This interview session is already completed");
        }

        List<FacultyInterviewTurn> turns = new ArrayList<>(turnRepository.findBySessionOrderByTurnIndexAsc(session));
        FacultyContext ctx = loadFacultyContext(session.getFaculty());

        FacultyInterviewTurn candidateTurn = new FacultyInterviewTurn();
        candidateTurn.setSession(session);
        candidateTurn.setTurnIndex(turns.size());
        candidateTurn.setSpeaker(InterviewSpeaker.CANDIDATE);
        candidateTurn.setMessage(request.getMessage().trim());
        candidateTurn = turnRepository.save(candidateTurn);
        turns.add(candidateTurn);

        String facultyReply;
        String provider;
        if (isLiveLlmAvailable()) {
            try {
                String systemPrompt = buildPersonaSystemPrompt(ctx, candidate, session.getTopicFocus());
                List<GeminiChatModel.ChatTurn> chatTurns = buildGeminiHistory(candidate, session.getTopicFocus(), turns);
                LiveCompletion live = completeLiveChat(systemPrompt, chatTurns);
                facultyReply = live.text();
                provider = live.provider();
            } catch (RuntimeException ex) {
                log.warn("Live LLM reply failed for session {}; falling back to local simulator: {}",
                        session.getId(), ex.getMessage());
                facultyReply = generateLocalFollowUp(ctx, candidate, session.getTopicFocus(), turns, request.getMessage().trim());
                provider = PROVIDER_LOCAL;
            }
        } else {
            facultyReply = generateLocalFollowUp(ctx, candidate, session.getTopicFocus(), turns, request.getMessage().trim());
            provider = PROVIDER_LOCAL;
        }

        if (!provider.equals(session.getProvider())) {
            session.setProvider(provider);
            session = sessionRepository.save(session);
        }

        FacultyInterviewTurn aiTurn = new FacultyInterviewTurn();
        aiTurn.setSession(session);
        aiTurn.setTurnIndex(turns.size());
        aiTurn.setSpeaker(InterviewSpeaker.FACULTY_AI);
        aiTurn.setMessage(facultyReply);
        aiTurn = turnRepository.save(aiTurn);
        turns.add(aiTurn);

        return InterviewSessionResponse.from(
                session,
                ctx.profile != null ? ctx.profile.getDepartment() : null,
                turns
        );
    }

    @Transactional
    public InterviewSessionResponse finishInterview(Long sessionId) {
        User candidate = userService.getCurrentUser();
        FacultyInterviewSession session = loadOwnedSession(sessionId, candidate);
        List<FacultyInterviewTurn> turns = turnRepository.findBySessionOrderByTurnIndexAsc(session);
        FacultyContext ctx = loadFacultyContext(session.getFaculty());

        if (session.getStatus() == InterviewSessionStatus.COMPLETED) {
            return InterviewSessionResponse.from(
                    session,
                    ctx.profile != null ? ctx.profile.getDepartment() : null,
                    turns
            );
        }

        EvaluationResult eval = evaluateInterview(ctx, candidate, session, turns);
        session.setOverallScore(eval.overallScore);
        session.setLiteratureScore(eval.literatureScore);
        session.setTechnicalScore(eval.technicalScore);
        session.setAlignmentScore(eval.alignmentScore);
        session.setFeedbackSummary(eval.feedbackSummary);
        session.setReadinessBrief(eval.readinessBrief);
        session.setStatus(InterviewSessionStatus.COMPLETED);
        session.setCompletedAt(Instant.now());
        if (eval.provider != null) {
            session.setProvider(eval.provider);
        }
        session = sessionRepository.save(session);

        eventPublisher.publishEvent(new AuditEvent(
                candidate,
                "FACULTY_INTERVIEW_COMPLETED",
                "FacultyInterviewSession",
                session.getId(),
                "Overall score: " + eval.overallScore
        ));

        return InterviewSessionResponse.from(
                session,
                ctx.profile != null ? ctx.profile.getDepartment() : null,
                turns
        );
    }

    @Transactional(readOnly = true)
    public List<InterviewSessionResponse> listMyInterviews(Long facultyId) {
        User candidate = userService.getCurrentUser();
        List<FacultyInterviewSession> sessions;
        if (facultyId != null) {
            User faculty = gateService.resolveActiveFaculty(facultyId);
            sessions = sessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(candidate, faculty);
        } else {
            sessions = sessionRepository.findByCandidateOrderByCreatedAtDesc(candidate);
        }

        List<InterviewSessionResponse> responses = new ArrayList<>();
        for (FacultyInterviewSession s : sessions) {
            String dept = facultyProfileRepository.findByUser(s.getFaculty())
                    .map(FacultyProfile::getDepartment)
                    .orElse(null);
            List<FacultyInterviewTurn> turns = turnRepository.findBySessionOrderByTurnIndexAsc(s);
            responses.add(InterviewSessionResponse.from(s, dept, turns));
        }
        return responses;
    }

    // ─── Context & Prompt Assembly ─────────────────────────────────────────────

    private FacultyInterviewSession loadOwnedSession(Long sessionId, User candidate) {
        FacultyInterviewSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Interview session not found"));
        if (!session.getCandidate().getId().equals(candidate.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You do not have access to this interview session");
        }
        return session;
    }

    private FacultyContext loadFacultyContext(User faculty) {
        FacultyProfile profile = facultyProfileRepository.findByUser(faculty).orElse(null);
        List<FacultyMaterial> materials = materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(faculty);
        List<ResearchProject> projects = researchProjectRepository.findByCreatedBy(faculty).stream()
                .filter(p -> p.getStatus() != ResearchProjectStatus.ARCHIVED)
                .toList();
        return new FacultyContext(faculty, profile, materials, projects);
    }

    private String buildPersonaSystemPrompt(FacultyContext ctx, User candidate, String topicFocus) {
        StringBuilder sb = new StringBuilder();
        sb.append("You are ").append(ctx.faculty.getFullName()).append(", a rigorous, thoughtful academic professor conducting a research screening interview with prospective collaborator ")
                .append(candidate.getFullName()).append(".\n\n");

        sb.append("### Faculty Profile\n");
        if (ctx.profile != null) {
            appendLine(sb, "Department", ctx.profile.getDepartment());
            appendLine(sb, "Expertise", ctx.profile.getExpertise());
            appendLine(sb, "Research Interests", ctx.profile.getResearchInterests());
            appendLine(sb, "Bio", ctx.profile.getBio());
            appendLine(sb, "Publications", ctx.profile.getPublications());
        } else {
            sb.append("Faculty member on InsightNest.\n");
        }

        if (!ctx.projects.isEmpty()) {
            sb.append("\n### Active Research Projects\n");
            for (ResearchProject p : ctx.projects) {
                sb.append("- ").append(p.getTitle());
                if (p.getLab() != null && !p.getLab().isBlank()) sb.append(" (Lab: ").append(p.getLab()).append(")");
                if (p.getInstitution() != null && !p.getInstitution().isBlank()) sb.append(" @ ").append(p.getInstitution());
                sb.append("\n");
                if (p.getRequiredSkills() != null && !p.getRequiredSkills().isBlank()) {
                    sb.append("  Skills: ").append(p.getRequiredSkills()).append("\n");
                }
                if (p.getDescription() != null && !p.getDescription().isBlank()) {
                    sb.append("  Overview: ").append(truncate(p.getDescription(), 400)).append("\n");
                }
            }
        }

        if (!ctx.materials.isEmpty()) {
            sb.append("\n### Your Uploaded Prerequisite Works & Readings (Reference these specifically!)\n");
            int idx = 1;
            for (FacultyMaterial m : ctx.materials) {
                sb.append(idx++).append(". [").append(m.getMaterialType()).append("] \"")
                        .append(m.getTitle()).append("\"");
                if (m.getVenue() != null && !m.getVenue().isBlank()) sb.append(" (").append(m.getVenue()).append(")");
                if (m.getPublicationYear() != null) sb.append(" (").append(m.getPublicationYear()).append(")");
                sb.append("\n");
                sb.append("   Summary: ").append(truncate(m.getSummary(), 450)).append("\n");
                if (m.getKeyTakeaways() != null && !m.getKeyTakeaways().isBlank()) {
                    sb.append("   Key Takeaways:\n").append(truncate(m.getKeyTakeaways(), 600)).append("\n");
                }
                if (m.getContentText() != null && !m.getContentText().isBlank()) {
                    sb.append("   Detailed Excerpt: ").append(truncate(m.getContentText(), 1600)).append("\n");
                }
            }
        }

        if (topicFocus != null && !topicFocus.isBlank()) {
            sb.append("\n### Candidate Requested Focus\n").append(topicFocus).append("\n");
        }

        sb.append("\n### Interview Conduct Rules\n")
                .append("- Stay strictly in first-person character as ").append(ctx.faculty.getFullName()).append(". Never mention being an AI or language model.\n")
                .append("- Ground every question in concrete concepts, methods, datasets, metrics, or limitations from your uploaded works and active projects above.\n")
                .append("- React briefly and constructively to the candidate's last answer (praising specificity or gently challenging vague claims), then ask EXACTLY ONE focused, intellectually rigorous follow-up question.\n")
                .append("- Keep each response concise (90 to 150 words), conversational yet scholarly, with zero markdown bullet walls.");

        return sb.toString();
    }

    private List<GeminiChatModel.ChatTurn> buildGeminiHistory(User candidate,
                                                              String topicFocus,
                                                              List<FacultyInterviewTurn> turns) {
        List<GeminiChatModel.ChatTurn> history = new ArrayList<>();
        // Gemini requires multiturn contents to start with a "user" turn and alternate cleanly.
        if (!turns.isEmpty() && turns.get(0).getSpeaker() == InterviewSpeaker.FACULTY_AI) {
            String kickoff = "Hello Professor, I am " + candidate.getFullName()
                    + " and I am ready for our research screening interview"
                    + (topicFocus != null ? " focusing on " + topicFocus : "") + ".";
            history.add(new GeminiChatModel.ChatTurn("user", kickoff));
        }
        for (FacultyInterviewTurn t : turns) {
            String role = t.getSpeaker() == InterviewSpeaker.FACULTY_AI ? "model" : "user";
            history.add(new GeminiChatModel.ChatTurn(role, t.getMessage()));
        }
        return history;
    }

    // ─── Context-Grounded Local Simulator ──────────────────────────────────────

    private String generateLocalOpening(FacultyContext ctx, User candidate, String topicFocus) {
        String firstName = candidate.getFullName().split("\\s+")[0];
        FacultyMaterial primary = selectFocusedMaterial(ctx.materials, topicFocus, 0);

        if (primary == null) {
            String focus = topicFocus != null ? topicFocus
                    : (ctx.profile != null && ctx.profile.getExpertise() != null ? ctx.profile.getExpertise() : "our group's research");
            return "Welcome, " + firstName + ". I'm " + ctx.faculty.getFullName()
                    + ", and I appreciate you taking time to prepare before reaching out. "
                    + "Let's focus our discussion on " + focus + ". "
                    + "What specific methodological gap or open question in this area drew you to our group, and what evidence from your prior work prepares you to investigate it?";
        }

        String takeaway = extractTakeawaySentence(primary, 0);
        String venueMeta = primary.getVenue() != null
                ? " (" + primary.getVenue() + (primary.getPublicationYear() != null ? ", " + primary.getPublicationYear() : "") + ")"
                : "";

        StringBuilder sb = new StringBuilder();
        sb.append("Welcome, ").append(firstName).append(". I'm ").append(ctx.faculty.getFullName())
                .append(", and I am glad we can have a focused research conversation")
                .append(topicFocus != null ? " centered on " + topicFocus : "").append(". ")
                .append("Let's start with my ").append(formatType(primary.getMaterialType()))
                .append(", \"").append(primary.getTitle()).append("\"").append(venueMeta).append(". ");
        if (!takeaway.isBlank()) {
            sb.append("A central claim there is that ").append(lowercaseFirst(takeaway)).append(" ");
        }
        sb.append("Walking through the methodology, which assumption in that work do you think is most vulnerable when deployed in a new setting, and how would you test for it?");
        return sb.toString();
    }

    private String generateLocalFollowUp(FacultyContext ctx,
                                         User candidate,
                                         String topicFocus,
                                         List<FacultyInterviewTurn> turns,
                                         String latestAnswer) {
        long candidateReplyCount = turns.stream().filter(t -> t.getSpeaker() == InterviewSpeaker.CANDIDATE).count();
        String lowerAnswer = latestAnswer.toLowerCase(Locale.ROOT);
        int wordCount = latestAnswer.trim().split("\\s+").length;

        List<String> matchedDomainTerms = findMatchedTerms(lowerAnswer, extractDomainTerms(ctx));
        List<String> matchedTechTerms = TECHNICAL_MARKERS.stream()
                .filter(lowerAnswer::contains)
                .limit(3)
                .toList();

        StringBuilder reaction = new StringBuilder();
        if (wordCount < 16) {
            reaction.append("That's a concise starting point, though in a lab screening I look for deeper experimental specificity. ");
        } else if (!matchedDomainTerms.isEmpty()) {
            String highlighted = String.join(" and ", matchedDomainTerms.subList(0, Math.min(2, matchedDomainTerms.size())));
            reaction.append("Good: connecting your answer directly to ").append(highlighted)
                    .append(" shows you engaged closely with our material. ");
        } else if (!matchedTechTerms.isEmpty()) {
            reaction.append("I appreciate the methodological framing around ")
                    .append(String.join(" and ", matchedTechTerms.subList(0, Math.min(2, matchedTechTerms.size()))))
                    .append(". ");
        } else {
            reaction.append("You raise a fair high-level intuition, though I want to ground this more tightly in our published evidence and experimental design. ");
        }

        if (candidateReplyCount == 1) {
            FacultyMaterial primary = selectFocusedMaterial(ctx.materials, topicFocus, 0);
            if (primary != null) {
                String secondTakeaway = extractTakeawaySentence(primary, 1);
                String excerptProbe = extractLimitationOrDetailSentence(primary);
                reaction.append("Staying with \"").append(primary.getTitle()).append("\", ");
                if (!secondTakeaway.isBlank()) {
                    reaction.append("recall our finding that ").append(lowercaseFirst(secondTakeaway)).append(" ");
                } else if (!excerptProbe.isBlank()) {
                    reaction.append(excerptProbe).append(" ");
                }
                reaction.append("If you had to design a decisive ablation or control experiment to separate true signal from confounding artifacts there, what baseline and primary failure metric would you report first?");
                return reaction.toString();
            }
        }

        if (candidateReplyCount == 2 && ctx.materials.size() >= 2) {
            FacultyMaterial secondary = selectFocusedMaterial(ctx.materials, topicFocus, 1);
            String takeaway = extractTakeawaySentence(secondary, 0);
            reaction.append("Let's broaden to my ").append(formatType(secondary.getMaterialType()))
                    .append(", \"").append(secondary.getTitle()).append("\". ");
            if (!takeaway.isBlank()) {
                reaction.append("We emphasize that ").append(lowercaseFirst(takeaway)).append(" ");
            }
            reaction.append("How does that standard align with your own past projects, and what trade-off would you navigate first when data quality or compute is constrained?");
            return reaction.toString();
        }

        if (!ctx.projects.isEmpty()) {
            ResearchProject proj = ctx.projects.get((int) ((candidateReplyCount - 1) % ctx.projects.size()));
            reaction.append("Bringing this into our active project, \"").append(proj.getTitle()).append("\"");
            if (proj.getLab() != null && !proj.getLab().isBlank()) {
                reaction.append(" in the ").append(proj.getLab());
            }
            reaction.append(": ");
            if (proj.getRequiredSkills() != null && !proj.getRequiredSkills().isBlank()) {
                reaction.append("the work draws heavily on ").append(proj.getRequiredSkills()).append(". ");
            }
            reaction.append("If you joined next month, what concrete 4-week milestone or replication experiment would you propose to prove traction early?");
            return reaction.toString();
        }

        reaction.append("To wrap up our technical probe: if we collaborated over the next semester, what single falsifiable hypothesis would you propose testing in your first four weeks, and what result would convince you to pivot?");
        return reaction.toString();
    }

    // ─── Evaluation & Scorecard ────────────────────────────────────────────────

    private EvaluationResult evaluateInterview(FacultyContext ctx,
                                               User candidate,
                                               FacultyInterviewSession session,
                                               List<FacultyInterviewTurn> turns) {
        long candidateTurns = turns.stream().filter(t -> t.getSpeaker() == InterviewSpeaker.CANDIDATE).count();
        if (isLiveLlmAvailable() && candidateTurns > 0) {
            try {
                EvaluationResult geminiEval = evaluateWithGemini(ctx, candidate, session, turns);
                if (geminiEval != null) {
                    return geminiEval;
                }
            } catch (Exception ex) {
                log.warn("Live LLM interview scorecard failed for session {}; falling back to deterministic rubric: {}",
                        session.getId(), ex.getMessage());
            }
        }
        return evaluateDeterministically(ctx, candidate, session, turns);
    }

    private EvaluationResult evaluateWithGemini(FacultyContext ctx,
                                                User candidate,
                                                FacultyInterviewSession session,
                                                List<FacultyInterviewTurn> turns) throws Exception {
        String evalSystem = "You are an academic admissions and research-fit evaluator assessing a practice faculty screening interview. "
                + "Respond with ONLY valid JSON matching exactly this schema: "
                + "{\"overallScore\": 0-100, \"literatureScore\": 0-100, \"technicalScore\": 0-100, \"alignmentScore\": 0-100, "
                + "\"feedbackSummary\": \"3-4 concise sentences of specific academic coaching\", "
                + "\"readinessBrief\": \"A concise, polished 1-paragraph direct-message outreach note written in first person by the candidate to the professor, referencing specific papers/concepts discussed and proposing a clear next step.\"}. "
                + "No markdown fences, no commentary outside JSON.";

        StringBuilder userPrompt = new StringBuilder();
        userPrompt.append("Professor: ").append(ctx.faculty.getFullName()).append("\n");
        if (ctx.profile != null) {
            appendLine(userPrompt, "Department", ctx.profile.getDepartment());
            appendLine(userPrompt, "Expertise", ctx.profile.getExpertise());
        }
        userPrompt.append("Uploaded Works:\n");
        for (FacultyMaterial m : ctx.materials) {
            userPrompt.append("- ").append(m.getTitle()).append(": ").append(truncate(m.getSummary(), 250)).append("\n");
        }
        userPrompt.append("\nInterview Transcript:\n");
        for (FacultyInterviewTurn t : turns) {
            String who = t.getSpeaker() == InterviewSpeaker.FACULTY_AI ? ctx.faculty.getFullName() : candidate.getFullName();
            userPrompt.append(who).append(": ").append(t.getMessage()).append("\n");
        }

        LiveCompletion live = completeLiveSingle(evalSystem, userPrompt.toString());
        String raw = live.text();
        Matcher matcher = JSON_BLOCK.matcher(raw);
        if (!matcher.find()) {
            throw new LlmException("LLM evaluation did not contain JSON object");
        }
        JsonNode node = objectMapper.readTree(matcher.group());
        int lit = clampScore(node.path("literatureScore").asInt(70));
        int tech = clampScore(node.path("technicalScore").asInt(70));
        int align = clampScore(node.path("alignmentScore").asInt(70));
        int overall = node.has("overallScore")
                ? clampScore(node.path("overallScore").asInt())
                : clampScore((int) Math.round(lit * 0.35 + tech * 0.35 + align * 0.30));
        String feedback = node.path("feedbackSummary").asText("").trim();
        String brief = node.path("readinessBrief").asText("").trim();
        if (feedback.isBlank() || brief.isBlank()) {
            throw new LlmException("LLM evaluation JSON missed feedbackSummary or readinessBrief");
        }
        return new EvaluationResult(overall, lit, tech, align, feedback, brief, live.provider());
    }

    private EvaluationResult evaluateDeterministically(FacultyContext ctx,
                                                       User candidate,
                                                       FacultyInterviewSession session,
                                                       List<FacultyInterviewTurn> turns) {
        List<FacultyInterviewTurn> candidateTurns = turns.stream()
                .filter(t -> t.getSpeaker() == InterviewSpeaker.CANDIDATE)
                .toList();

        if (candidateTurns.isEmpty()) {
            String primaryTitle = ctx.materials.isEmpty() ? "the professor's research" : "\"" + ctx.materials.get(0).getTitle() + "\"";
            String feedback = "You ended the practice interview before submitting any responses. "
                    + "To get meaningful coaching, answer at least two to three questions citing specific assumptions, baselines, or limitations from " + primaryTitle + ".";
            String brief = "Dear " + ctx.faculty.getFullName() + ", I have reviewed your uploaded works including " + primaryTitle
                    + " and would welcome the opportunity to discuss potential research alignment with your group.";
            return new EvaluationResult(30, 28, 30, 32, feedback, brief, session.getProvider());
        }

        String combinedAnswers = candidateTurns.stream()
                .map(FacultyInterviewTurn::getMessage)
                .collect(Collectors.joining(" "));
        String lowerAnswers = combinedAnswers.toLowerCase(Locale.ROOT);
        int totalWords = combinedAnswers.trim().split("\\s+").length;
        int avgWords = totalWords / candidateTurns.size();

        Set<String> domainTerms = extractDomainTerms(ctx);
        List<String> matchedDomainTerms = findMatchedTerms(lowerAnswers, domainTerms);
        List<String> matchedTechTerms = TECHNICAL_MARKERS.stream()
                .filter(lowerAnswers::contains)
                .toList();

        // Check whether candidate referenced material titles or project terms
        List<String> citedWorks = new ArrayList<>();
        for (FacultyMaterial m : ctx.materials) {
            Set<String> titleTokens = tokenize(m.getTitle());
            long overlap = titleTokens.stream().filter(lowerAnswers::contains).count();
            if (overlap >= 2 || (titleTokens.size() == 1 && overlap == 1)) {
                citedWorks.add(m.getTitle());
            }
        }

        Set<String> projectTerms = new LinkedHashSet<>();
        for (ResearchProject p : ctx.projects) {
            projectTerms.addAll(tokenize(p.getTitle()));
            projectTerms.addAll(tokenize(p.getRequiredSkills()));
            projectTerms.addAll(tokenize(p.getTags()));
            projectTerms.addAll(tokenize(p.getField()));
        }
        if (ctx.profile != null) {
            projectTerms.addAll(tokenize(ctx.profile.getExpertise()));
            projectTerms.addAll(tokenize(ctx.profile.getResearchInterests()));
        }
        List<String> matchedAlignmentTerms = findMatchedTerms(lowerAnswers, projectTerms);

        int literatureScore = clampScore(
                44
                        + Math.min(26, matchedDomainTerms.size() * 4)
                        + Math.min(18, citedWorks.size() * 10)
                        + (candidateTurns.size() >= 2 ? 6 : 0)
                        + (avgWords >= 35 ? 4 : 0)
        );

        int technicalScore = clampScore(
                42
                        + Math.min(30, matchedTechTerms.size() * 5)
                        + Math.min(16, avgWords / 4)
                        + Math.min(10, candidateTurns.size() * 3)
        );

        int alignmentScore = clampScore(
                46
                        + Math.min(28, matchedAlignmentTerms.size() * 5)
                        + (session.getTopicFocus() != null ? 5 : 0)
                        + Math.min(12, candidateTurns.size() * 4)
                        + (totalWords >= 80 ? 5 : 0)
        );

        int overallScore = clampScore((int) Math.round(literatureScore * 0.35 + technicalScore * 0.35 + alignmentScore * 0.30));

        String referencedWork = !citedWorks.isEmpty()
                ? "\"" + citedWorks.get(0) + "\""
                : (!ctx.materials.isEmpty() ? "\"" + ctx.materials.get(0).getTitle() + "\"" : "the professor's research");

        StringBuilder feedback = new StringBuilder();
        feedback.append("Across ").append(candidateTurns.size()).append(" response")
                .append(candidateTurns.size() == 1 ? "" : "s")
                .append(" (").append(totalWords).append(" words total), you achieved an overall readiness score of ")
                .append(overallScore).append("/100. ");

        if (!matchedDomainTerms.isEmpty()) {
            feedback.append("Strengths: you grounded your answers in domain concepts including ")
                    .append(String.join(", ", matchedDomainTerms.subList(0, Math.min(4, matchedDomainTerms.size()))))
                    .append(". ");
        } else {
            feedback.append("Opportunity: cite specific empirical details, datasets, or constraints directly from ")
                    .append(referencedWork).append(" to demonstrate deep reading. ");
        }

        if (matchedTechTerms.size() >= 3) {
            feedback.append("Your methodological rigor stood out through discussion of ")
                    .append(String.join(", ", matchedTechTerms.subList(0, Math.min(3, matchedTechTerms.size()))))
                    .append(". ");
        } else {
            feedback.append("Strengthen technical depth by explicitly naming your baseline, validation split, and primary failure metric. ");
        }

        if (!ctx.projects.isEmpty()) {
            feedback.append("Next step: tie your proposed first-month experiment directly to \"")
                    .append(ctx.projects.get(0).getTitle()).append("\" when you message ")
                    .append(ctx.faculty.getFullName()).append(".");
        }

        String focusClause = session.getTopicFocus() != null
                ? session.getTopicFocus()
                : (!ctx.projects.isEmpty() ? ctx.projects.get(0).getTitle() : referencedWork);

        String conceptClause = !matchedDomainTerms.isEmpty()
                ? String.join(", ", matchedDomainTerms.subList(0, Math.min(3, matchedDomainTerms.size())))
                : (!matchedTechTerms.isEmpty()
                ? String.join(", ", matchedTechTerms.subList(0, Math.min(3, matchedTechTerms.size())))
                : "methodology, validation trade-offs, and open limitations");

        String readinessBrief = "Dear " + ctx.faculty.getFullName() + ",\n\n"
                + "I have completed the prerequisite readings on your InsightNest Faculty Hub, particularly " + referencedWork
                + ", and prepared around " + focusClause + ". "
                + "In reviewing your work, I am especially interested in investigating " + conceptClause
                + " through a focused replication and ablation study. "
                + "I would be grateful for a brief conversation on how my background could contribute to your group's active research.\n\n"
                + "Best regards,\n" + candidate.getFullName();

        return new EvaluationResult(
                overallScore,
                literatureScore,
                technicalScore,
                alignmentScore,
                feedback.toString().trim(),
                readinessBrief,
                session.getProvider()
        );
    }

    // ─── Text Helpers ──────────────────────────────────────────────────────────

    private FacultyMaterial selectFocusedMaterial(List<FacultyMaterial> materials, String topicFocus, int fallbackIndex) {
        if (materials.isEmpty()) return null;
        if (topicFocus != null && !topicFocus.isBlank() && fallbackIndex == 0) {
            Set<String> focusTokens = tokenize(topicFocus);
            FacultyMaterial best = materials.stream()
                    .max(Comparator.comparingLong(m -> {
                        String blob = (m.getTitle() + " " + m.getSummary() + " " + (m.getKeyTakeaways() == null ? "" : m.getKeyTakeaways()))
                                .toLowerCase(Locale.ROOT);
                        return focusTokens.stream().filter(blob::contains).count();
                    }))
                    .orElse(materials.get(0));
            String blob = (best.getTitle() + " " + best.getSummary()).toLowerCase(Locale.ROOT);
            if (focusTokens.stream().anyMatch(blob::contains)) {
                return best;
            }
        }
        return materials.get(Math.min(fallbackIndex, materials.size() - 1));
    }

    private String extractTakeawaySentence(FacultyMaterial material, int index) {
        if (material.getKeyTakeaways() != null && !material.getKeyTakeaways().isBlank()) {
            List<String> lines = Arrays.stream(material.getKeyTakeaways().split("\\r?\\n"))
                    .map(s -> s.replaceFirst("^[•\\-*\\d.)\\s]+", "").trim())
                    .filter(s -> s.length() > 15)
                    .toList();
            if (index < lines.size()) {
                return ensurePeriod(lines.get(index));
            }
        }
        if (index == 0 && material.getSummary() != null && !material.getSummary().isBlank()) {
            return ensurePeriod(truncate(material.getSummary().trim(), 200));
        }
        return "";
    }

    private String extractLimitationOrDetailSentence(FacultyMaterial material) {
        if (material.getContentText() == null || material.getContentText().isBlank()) return "";
        String[] paragraphs = material.getContentText().split("\\r?\\n\\s*\\r?\\n");
        String candidatePara = paragraphs[paragraphs.length - 1].trim();
        int dot = candidatePara.indexOf(". ");
        if (dot > 30 && dot < 240) {
            return candidatePara.substring(0, dot + 1);
        }
        return ensurePeriod(truncate(candidatePara, 200));
    }

    private Set<String> extractDomainTerms(FacultyContext ctx) {
        Set<String> terms = new LinkedHashSet<>();
        for (FacultyMaterial m : ctx.materials) {
            terms.addAll(tokenize(m.getTitle()));
            terms.addAll(tokenize(m.getKeyTakeaways()));
            terms.addAll(tokenize(m.getSummary()));
        }
        for (ResearchProject p : ctx.projects) {
            terms.addAll(tokenize(p.getTitle()));
            terms.addAll(tokenize(p.getTags()));
            terms.addAll(tokenize(p.getField()));
        }
        if (ctx.profile != null) {
            terms.addAll(tokenize(ctx.profile.getExpertise()));
            terms.addAll(tokenize(ctx.profile.getResearchInterests()));
        }
        return terms;
    }

    private Set<String> tokenize(String text) {
        if (text == null || text.isBlank()) return Set.of();
        return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^a-z0-9-]+"))
                .filter(tok -> tok.length() >= 5 && !STOP_WORDS.contains(tok))
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private List<String> findMatchedTerms(String lowerText, Set<String> vocabulary) {
        List<String> matched = new ArrayList<>();
        for (String term : vocabulary) {
            if (lowerText.contains(term)) {
                matched.add(term);
            }
        }
        return matched;
    }

    private String formatType(FacultyMaterialType type) {
        if (type == null) return "work";
        return switch (type) {
            case PAPER -> "paper";
            case LAB_GUIDE -> "lab guide";
            case PREPRINT -> "preprint";
            case SYLLABUS -> "syllabus";
            case READING_LIST -> "reading list";
        };
    }

    private String lowercaseFirst(String text) {
        if (text == null || text.isBlank()) return "";
        if (text.length() > 1 && Character.isUpperCase(text.charAt(0)) && Character.isUpperCase(text.charAt(1))) {
            return text; // Preserve acronyms like CCBN, GIS, IRB
        }
        return Character.toLowerCase(text.charAt(0)) + text.substring(1);
    }

    private String ensurePeriod(String text) {
        if (text == null || text.isBlank()) return "";
        char last = text.charAt(text.length() - 1);
        return (last == '.' || last == '?' || last == '!') ? text : text + ".";
    }

    private void appendLine(StringBuilder sb, String label, String value) {
        if (value != null && !value.isBlank()) {
            sb.append(label).append(": ").append(value.trim()).append("\n");
        }
    }

    private String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private int clampScore(int score) {
        return Math.max(0, Math.min(100, score));
    }

    private record FacultyContext(
            User faculty,
            FacultyProfile profile,
            List<FacultyMaterial> materials,
            List<ResearchProject> projects
    ) {}

    private record EvaluationResult(
            int overallScore,
            int literatureScore,
            int technicalScore,
            int alignmentScore,
            String feedbackSummary,
            String readinessBrief,
            String provider
    ) {}
}

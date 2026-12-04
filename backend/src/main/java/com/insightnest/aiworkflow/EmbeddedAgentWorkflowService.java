package com.insightnest.aiworkflow;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.aiworkflow.AgenticLlmGateway.GatewayOutcome;
import com.insightnest.aiworkflow.dto.ApplicationCriticRequest;
import com.insightnest.aiworkflow.dto.ApplicationCriticResponse;
import com.insightnest.aiworkflow.dto.CitedArchiveSourceDto;
import com.insightnest.aiworkflow.dto.ComparableCampaignDto;
import com.insightnest.aiworkflow.dto.CorrespondenceCopilotRequest;
import com.insightnest.aiworkflow.dto.CorrespondenceCopilotResponse;
import com.insightnest.aiworkflow.dto.ForumGroundingRequest;
import com.insightnest.aiworkflow.dto.ForumGroundingResponse;
import com.insightnest.aiworkflow.dto.GrantDiligenceRequest;
import com.insightnest.aiworkflow.dto.GrantDiligenceResponse;
import com.insightnest.aiworkflow.dto.GrantMilestoneCheckDto;
import com.insightnest.aiworkflow.dto.PaperSynthesisRequest;
import com.insightnest.aiworkflow.dto.PaperSynthesisResponse;
import com.insightnest.aiworkflow.dto.RebuttalMatrixRequest;
import com.insightnest.aiworkflow.dto.RebuttalMatrixResponse;
import com.insightnest.aiworkflow.dto.RebuttalRowDto;
import com.insightnest.aiworkflow.dto.RecommendedLabOrFacultyDto;
import com.insightnest.aiworkflow.dto.RelatedLibraryItemDto;
import com.insightnest.community.BlogPost;
import com.insightnest.community.BlogPostRepository;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.FacultyInterviewSession;
import com.insightnest.faculty.FacultyInterviewSessionRepository;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialRead;
import com.insightnest.faculty.FacultyMaterialReadRepository;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.faculty.InterviewSessionStatus;
import com.insightnest.forum.ForumComment;
import com.insightnest.forum.ForumCommentRepository;
import com.insightnest.forum.ForumThread;
import com.insightnest.forum.ForumThreadRepository;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.dto.BudgetItemDto;
import com.insightnest.funding.dto.MilestoneItemDto;
import com.insightnest.messaging.Conversation;
import com.insightnest.messaging.ConversationMessage;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.ml.AdmissionLikelihoodModel;
import com.insightnest.ml.dto.SimilarEntityItemDto;
import com.insightnest.ml.vector.EmbeddingClient;
import com.insightnest.ml.vector.SemanticVectorStoreService;
import com.insightnest.ml.vector.SemanticVectorStoreService.VectorSearchHit;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.subscription.BillingCycle;
import com.insightnest.subscription.SubscriptionPlan;
import com.insightnest.subscription.UserSubscription;
import com.insightnest.subscription.UserSubscriptionRepository;
import com.insightnest.university.University;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Service
public class EmbeddedAgentWorkflowService {

    public static final int FREE_MONTHLY_CREDIT_LIMIT = 5;
    public static final String FREE_CREDIT_EXHAUSTED_MESSAGE =
            "You have used all 5 Free Scholar AI workflow credits this month. Activate Researcher Pro on #/pricing for unlimited agentic workflows.";

    private static final Pattern NUMBERED_OR_BULLET_LINE =
            Pattern.compile("^(?:(?:Reviewer\\s*\\d+[:.-]?\\s*)?(?:R\\d+\\.\\d+|\\(\\d+\\)|\\[\\d+\\]|\\d+[.)]|[-*•]))\\s+", Pattern.CASE_INSENSITIVE);

    private final AgenticLlmGateway llmGateway;
    private final SemanticVectorStoreService vectorStore;
    private final AdmissionLikelihoodModel admissionModel;
    private final UserSubscriptionRepository subscriptionRepository;
    private final UserService userService;
    private final UserRepository userRepository;
    private final FacultyMaterialRepository materialRepository;
    private final FacultyMaterialReadRepository materialReadRepository;
    private final FacultyInterviewSessionRepository interviewSessionRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final ConversationRepository conversationRepository;
    private final ConversationMessageRepository conversationMessageRepository;
    private final ProgramRepository programRepository;
    private final ScholarshipRepository scholarshipRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final ForumThreadRepository forumThreadRepository;
    private final ForumCommentRepository forumCommentRepository;
    private final BlogPostRepository blogPostRepository;
    private final ObjectMapper objectMapper;

    public EmbeddedAgentWorkflowService(
            AgenticLlmGateway llmGateway,
            SemanticVectorStoreService vectorStore,
            AdmissionLikelihoodModel admissionModel,
            UserSubscriptionRepository subscriptionRepository,
            UserService userService,
            UserRepository userRepository,
            FacultyMaterialRepository materialRepository,
            FacultyMaterialReadRepository materialReadRepository,
            FacultyInterviewSessionRepository interviewSessionRepository,
            FacultyProfileRepository facultyProfileRepository,
            LearnerProfileRepository learnerProfileRepository,
            ConversationRepository conversationRepository,
            ConversationMessageRepository conversationMessageRepository,
            ProgramRepository programRepository,
            ScholarshipRepository scholarshipRepository,
            ResearchProjectRepository researchProjectRepository,
            FundingCampaignRepository fundingCampaignRepository,
            ForumThreadRepository forumThreadRepository,
            ForumCommentRepository forumCommentRepository,
            BlogPostRepository blogPostRepository,
            ObjectMapper objectMapper
    ) {
        this.llmGateway = llmGateway;
        this.vectorStore = vectorStore;
        this.admissionModel = admissionModel;
        this.subscriptionRepository = subscriptionRepository;
        this.userService = userService;
        this.userRepository = userRepository;
        this.materialRepository = materialRepository;
        this.materialReadRepository = materialReadRepository;
        this.interviewSessionRepository = interviewSessionRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.conversationRepository = conversationRepository;
        this.conversationMessageRepository = conversationMessageRepository;
        this.programRepository = programRepository;
        this.scholarshipRepository = scholarshipRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.forumThreadRepository = forumThreadRepository;
        this.forumCommentRepository = forumCommentRepository;
        this.blogPostRepository = blogPostRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Workflow 1A: Paper Methodology Synthesis & Viva Prep
    // ──────────────────────────────────────────────────────────────────────────

    @Transactional
    public PaperSynthesisResponse synthesizePaper(PaperSynthesisRequest request) {
        if (request == null || request.materialId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "materialId is required");
        }
        User actor = userService.getCurrentUser();
        FacultyMaterial material = materialRepository.findById(request.materialId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty material not found"));

        Integer remainingCredits = consumeWorkflowCredit(actor);

        String retrievalQuery = joinNonBlank(" ",
                material.getTitle(), material.getSummary(), material.getKeyTakeaways(), material.getVenue());
        List<RelatedLibraryItemDto> relatedResources = vectorStore.knnSearch(retrievalQuery, Set.of("RESOURCE"), 4)
                .stream()
                .map(hit -> new RelatedLibraryItemDto(
                        hit.entry().entityId(),
                        hit.entry().title(),
                        hit.entry().route(),
                        hit.matchPercent()
                ))
                .toList();

        List<String> sectionHeadings = parseSectionHeadings(material.getSectionOutlineJson());
        List<String> concepts = vectorStore.getEmbeddingClient()
                .topConceptLabels(vectorStore.embedQuery256d(retrievalQuery), 3);
        String piName = material.getFaculty() != null ? material.getFaculty().getFullName() : "the Principal Investigator";

        List<String> agentSteps = List.of(
                "Loaded metadata, DOI, shared abstract, and " + (sectionHeadings.isEmpty() ? "structural outline" : sectionHeadings.size() + " parsed section headings") + " for \"" + material.getTitle() + "\"",
                "Retrieved " + relatedResources.size() + " 256d cosine k-NN archive papers from the Library Resource index",
                "Synthesized methodological thesis, underlying assumptions, and boundary conditions (copyright-safe: zero verbatim full-text exposure)",
                "Formulated targeted Viva Voce preparation questions aligned with " + piName + "'s research programme"
        );

        String sysPrompt = "You are a rigorous academic research methodology synthesizer. Return ONLY valid JSON with keys: "
                + "methodologicalThesis (string), keyAssumptions (array of 3 strings), vulnerableEdgeCases (array of 3 strings), "
                + "vivaPrepQuestions (array of 3 strings). Never quote raw full-text passages verbatim and never use em-dashes.";
        String userPrompt = "Title: " + material.getTitle()
                + "\nVenue/Year: " + joinNonBlank(" ", material.getVenue(), material.getPublicationYear() != null ? String.valueOf(material.getPublicationYear()) : null)
                + "\nDOI: " + nullToEmpty(material.getDoi())
                + "\nAbstract: " + nullToEmpty(material.getSummary())
                + "\nKey Takeaways: " + nullToEmpty(material.getKeyTakeaways())
                + "\nSection Outline: " + String.join(" | ", sectionHeadings);

        GatewayOutcome<PaperDraft> outcome = llmGateway.executeStructured(
                sysPrompt,
                userPrompt,
                node -> {
                    String thesis = cleanText(node.path("methodologicalThesis").asText(""));
                    List<String> assumptions = readStringArray(node.path("keyAssumptions"));
                    List<String> edgeCases = readStringArray(node.path("vulnerableEdgeCases"));
                    List<String> questions = readStringArray(node.path("vivaPrepQuestions"));
                    if (thesis.isBlank() || assumptions.isEmpty() || edgeCases.isEmpty() || questions.isEmpty()) {
                        return null;
                    }
                    return new PaperDraft(thesis, assumptions, edgeCases, questions);
                },
                () -> buildGroundedPaperDraft(material, sectionHeadings, concepts, piName)
        );

        PaperDraft d = outcome.payload();
        return new PaperSynthesisResponse(
                material.getId(),
                material.getTitle(),
                outcome.providerUsed(),
                agentSteps,
                d.methodologicalThesis(),
                d.keyAssumptions(),
                d.vulnerableEdgeCases(),
                d.vivaPrepQuestions(),
                relatedResources,
                remainingCredits
        );
    }

    private record PaperDraft(
            String methodologicalThesis,
            List<String> keyAssumptions,
            List<String> vulnerableEdgeCases,
            List<String> vivaPrepQuestions
    ) {
    }

    private PaperDraft buildGroundedPaperDraft(
            FacultyMaterial m,
            List<String> sections,
            List<String> concepts,
            String piName
    ) {
        String domainFocus = concepts.isEmpty() ? "empirical modeling and domain validation" : String.join(" and ", concepts.subList(0, Math.min(2, concepts.size())));
        String venueRef = notBlank(m.getVenue())
                ? "published in " + m.getVenue() + (m.getPublicationYear() != null ? " (" + m.getPublicationYear() + ")" : "")
                : "authored by " + piName;
        String sectionRef = sections.isEmpty()
                ? "problem formulation, experimental design, and quantitative evaluation"
                : String.join(", ", sections.subList(0, Math.min(3, sections.size())));

        String thesis = "This study (" + venueRef + ") investigates " + m.getTitle()
                + " through a structured framework spanning " + sectionRef
                + ", advancing " + domainFocus + " under controlled empirical evaluation.";

        List<String> assumptions = List.of(
                "Observational and benchmark distributions used to validate " + m.getTitle() + " remain representative under deployment shift.",
                "Measurement noise, hyperparameter sensitivity, and preprocessing choices across " + sectionRef + " do not confound primary effect estimates.",
                notBlank(m.getKeyTakeaways())
                        ? "Core structural premise highlighted by the authors: " + truncateClean(m.getKeyTakeaways(), 165)
                        : "Baseline comparators share matched compute, sample resolution, and evaluation protocols."
        );

        List<String> edgeCases = List.of(
                "Out-of-distribution regime shifts, scarce labeled data, or non-stationary boundary conditions outside the evaluated benchmark.",
                "Computational or sample-efficiency bottlenecks when scaling the methodology from controlled lab splits to high-noise field settings.",
                "Sensitivity to missing covariates, unobserved confounders, or ablation of secondary regularization terms."
        );

        List<String> vivaQuestions = List.of(
                "Which specific methodological assumption in \"" + m.getTitle() + "\" would fail first under real-world distribution shift, and how would you test it?",
                "If you designed an ablation or follow-up experiment in " + piName + "'s lab, what baseline and evaluation metric would you add?",
                "How do the trade-offs between model expressiveness, interpretability, and sample efficiency manifest across " + sectionRef + "?"
        );

        return new PaperDraft(thesis, assumptions, edgeCases, vivaQuestions);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Workflow 1B: Scholarly Correspondence Copilot
    // ──────────────────────────────────────────────────────────────────────────

    @Transactional
    public CorrespondenceCopilotResponse correspondenceCopilot(CorrespondenceCopilotRequest request) {
        if (request == null || !notBlank(request.mode())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "mode is required (CANDIDATE_OUTREACH or FACULTY_FIT_SUMMARY)");
        }
        String mode = request.mode().trim().toUpperCase(Locale.ROOT);
        if (!"CANDIDATE_OUTREACH".equals(mode) && !"FACULTY_FIT_SUMMARY".equals(mode)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "mode must be CANDIDATE_OUTREACH or FACULTY_FIT_SUMMARY");
        }

        User actor = userService.getCurrentUser();
        Conversation conv = null;
        List<ConversationMessage> messages = List.of();
        if (request.conversationId() != null) {
            conv = conversationRepository.findById(request.conversationId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Conversation not found"));
            boolean participant = (conv.getInitiator() != null && Objects.equals(conv.getInitiator().getId(), actor.getId()))
                    || (conv.getRecipient() != null && Objects.equals(conv.getRecipient().getId(), actor.getId()))
                    || (actor.getRoles() != null && actor.getRoles().contains(Role.ADMIN));
            if (!participant) {
                throw new ApiException(HttpStatus.FORBIDDEN, "Not a participant in this conversation");
            }
            messages = conversationMessageRepository.findByConversationOrderBySentAtAsc(conv);
        }

        User faculty;
        User candidate;
        if ("CANDIDATE_OUTREACH".equals(mode)) {
            candidate = actor;
            if (request.facultyId() != null) {
                faculty = userRepository.findById(request.facultyId())
                        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty member not found"));
            } else if (conv != null) {
                faculty = Objects.equals(conv.getInitiator().getId(), actor.getId()) ? conv.getRecipient() : conv.getInitiator();
            } else {
                throw new ApiException(HttpStatus.BAD_REQUEST, "facultyId or conversationId is required");
            }
        } else {
            if (conv != null) {
                boolean initiatorFaculty = conv.getInitiator().getRoles() != null && conv.getInitiator().getRoles().contains(Role.FACULTY);
                faculty = initiatorFaculty ? conv.getInitiator() : conv.getRecipient();
                candidate = Objects.equals(faculty.getId(), conv.getInitiator().getId()) ? conv.getRecipient() : conv.getInitiator();
            } else if (request.facultyId() != null) {
                faculty = userRepository.findById(request.facultyId())
                        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty member not found"));
                candidate = actor;
            } else {
                faculty = actor;
                candidate = actor;
            }
        }

        Integer remainingCredits = consumeWorkflowCredit(actor);

        FacultyProfile fp = facultyProfileRepository.findByUser(faculty).orElse(null);
        LearnerProfile lp = learnerProfileRepository.findByUser(candidate).orElse(null);
        List<ResearchProject> labProjects = researchProjectRepository.findByCreatedBy(faculty);
        List<FacultyMaterialRead> reads = materialReadRepository.findByReaderAndMaterialFaculty(candidate, faculty);
        List<FacultyInterviewSession> vivas = interviewSessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(candidate, faculty);
        Optional<FacultyInterviewSession> completedViva = vivas.stream()
                .filter(s -> s.getStatus() == InterviewSessionStatus.COMPLETED && s.getOverallScore() != null)
                .findFirst();

        List<String> agentSteps = List.of(
                "Resolved scholarly dossier between " + candidate.getFullName() + " and " + faculty.getFullName(),
                "Inspected " + reads.size() + " verified paper reviews and " + (completedViva.isPresent() ? "completed AI Viva (" + completedViva.get().getOverallScore() + "/100)" : "AI Viva preparation state"),
                "Cross-referenced " + labProjects.size() + " active lab openings" + (messages.isEmpty() ? "" : " and " + messages.size() + " thread messages"),
                "Synthesized grounded " + ("CANDIDATE_OUTREACH".equals(mode) ? "academic outreach draft" : "PI candidate evaluation summary")
        );

        final Conversation finalConv = conv;
        final List<ConversationMessage> finalMessages = messages;

        String sysPrompt = "You are an academic correspondence copilot. Return ONLY valid JSON with keys: "
                + "headlineSummary (string), suggestedSubject (string), draftedMessage (string), talkingPoints (array of 3 strings). "
                + "Keep tone concise, scholarly, specific to actual papers/viva/projects, with zero generic flattery and zero em-dashes.";
        String userPrompt = "Mode: " + mode
                + "\nFaculty: " + faculty.getFullName() + " (" + (fp != null ? nullToEmpty(fp.getDepartment()) : "Faculty") + ", interests: " + (fp != null ? nullToEmpty(fp.getResearchInterests()) : "") + ")"
                + "\nCandidate: " + candidate.getFullName() + " (bio/projects: " + (lp != null ? joinNonBlank("; ", lp.getEducationHistory(), lp.getProjects(), lp.getPublications()) : "Scholar") + ")"
                + "\nVerified Papers Read: " + reads.stream().map(r -> r.getMaterial().getTitle() + " (score " + r.getComprehensionScore() + ")").toList()
                + "\nCompleted Viva: " + completedViva.map(v -> "Overall " + v.getOverallScore() + "/100 on " + nullToEmpty(v.getTopicFocus())).orElse("Not yet completed")
                + "\nLab Projects: " + labProjects.stream().map(ResearchProject::getTitle).limit(3).toList()
                + "\nDraft Context: " + nullToEmpty(request.draftContext());

        GatewayOutcome<CopilotDraft> outcome = llmGateway.executeStructured(
                sysPrompt,
                userPrompt,
                node -> {
                    String headline = cleanText(node.path("headlineSummary").asText(""));
                    String subj = cleanText(node.path("suggestedSubject").asText(""));
                    String body = cleanText(node.path("draftedMessage").asText(""));
                    List<String> pts = readStringArray(node.path("talkingPoints"));
                    if (headline.isBlank() || body.isBlank() || pts.isEmpty()) {
                        return null;
                    }
                    return new CopilotDraft(headline, subj.isBlank() ? null : subj, body, pts);
                },
                () -> buildGroundedCorrespondenceDraft(
                        mode, faculty, candidate, fp, lp, labProjects, reads, completedViva.orElse(null), finalConv, finalMessages, request.draftContext())
        );

        CopilotDraft d = outcome.payload();
        return new CorrespondenceCopilotResponse(
                mode,
                outcome.providerUsed(),
                agentSteps,
                d.headlineSummary(),
                d.suggestedSubject(),
                d.draftedMessage(),
                d.talkingPoints(),
                remainingCredits
        );
    }

    private record CopilotDraft(
            String headlineSummary,
            String suggestedSubject,
            String draftedMessage,
            List<String> talkingPoints
    ) {
    }

    private CopilotDraft buildGroundedCorrespondenceDraft(
            String mode,
            User faculty,
            User candidate,
            FacultyProfile fp,
            LearnerProfile lp,
            List<ResearchProject> labProjects,
            List<FacultyMaterialRead> reads,
            FacultyInterviewSession viva,
            Conversation conv,
            List<ConversationMessage> messages,
            String draftContext
    ) {
        String paperTitle = !reads.isEmpty() && reads.get(0).getMaterial() != null
                ? reads.get(0).getMaterial().getTitle()
                : null;
        String projectTitle = !labProjects.isEmpty() ? labProjects.get(0).getTitle() : null;
        String deptFocus = fp != null && notBlank(fp.getResearchInterests())
                ? fp.getResearchInterests()
                : (fp != null && notBlank(fp.getDepartment()) ? fp.getDepartment() : "your research group");

        String headline;
        String subject;
        String body;
        List<String> points = new ArrayList<>();

        if ("CANDIDATE_OUTREACH".equals(mode)) {
            int avgReadScore = (int) Math.round(reads.stream()
                    .filter(r -> r.getComprehensionScore() != null)
                    .mapToInt(FacultyMaterialRead::getComprehensionScore)
                    .average()
                    .orElse(0.0));
            headline = "Grounded outreach to " + faculty.getFullName()
                    + " citing " + reads.size() + " reviewed paper(s)"
                    + (viva != null ? " and AI Viva score " + viva.getOverallScore() + "/100." : ".");
            subject = "Prospective Research Collaboration: "
                    + (projectTitle != null ? projectTitle : truncateClean(deptFocus, 52))
                    + " (" + candidate.getFullName() + ")";

            StringBuilder msg = new StringBuilder();
            msg.append("Dear ").append(faculty.getFullName()).append(",\n\n");
            msg.append("I am writing to express my strong interest in contributing to ")
                    .append(projectTitle != null ? "\"" + projectTitle + "\"" : deptFocus).append(". ");
            if (paperTitle != null) {
                msg.append("After reviewing your work on \"").append(paperTitle).append("\", ");
                msg.append("I was particularly drawn to its methodological evaluation and potential extensions under distribution shift. ");
            }
            if (lp != null && (notBlank(lp.getProjects()) || notBlank(lp.getEducationHistory()))) {
                msg.append("\n\nMy background includes ")
                        .append(truncateClean(joinNonBlank("; ", lp.getEducationHistory(), lp.getProjects()), 180))
                        .append(". ");
            }
            if (viva != null) {
                msg.append("I have also completed your prerequisite reading review and technical viva preparation (score ")
                        .append(viva.getOverallScore()).append("/100). ");
            }
            if (notBlank(draftContext)) {
                msg.append("Specifically, I would value discussing ").append(truncateClean(draftContext, 140)).append(". ");
            }
            msg.append("\n\nWould you be open to a brief 15-minute conversation regarding upcoming lab milestones?\n\nSincerely,\n")
                    .append(candidate.getFullName());
            body = msg.toString();

            points.add(paperTitle != null
                    ? "Reference specific experimental trade-offs from \"" + paperTitle + "\"" + (avgReadScore > 0 ? " (verified review " + avgReadScore + "%)." : ".")
                    : "Complete prerequisite paper reviews on the professor's hub before sending to qualify for Priority Inbox.");
            points.add(projectTitle != null
                    ? "Connect your technical portfolio directly to open deliverables in \"" + projectTitle + "\"."
                    : "Propose one concrete falsifiable hypothesis aligned with " + truncateClean(deptFocus, 70) + ".");
            points.add(viva != null
                    ? "Attach your completed AI Viva scorecard (" + viva.getOverallScore() + "/100) to signal verified technical readiness."
                    : "Keep the initial note under 180 words with a clear, low-friction agenda.");
        } else {
            boolean priorityVerified = !reads.isEmpty() && viva != null;
            headline = (priorityVerified ? "Priority-Verified Candidate: " : "Candidate Fit Summary: ")
                    + candidate.getFullName() + " (" + reads.size() + " paper review(s)"
                    + (viva != null ? ", Viva " + viva.getOverallScore() + "/100" : ", Viva pending") + ").";
            subject = conv != null ? "Re: " + conv.getSubject() : "Research Group Follow-Up: " + candidate.getFullName();

            String lastMsgNote = !messages.isEmpty()
                    ? "Thank you for your detailed note regarding " + truncateClean(messages.get(messages.size() - 1).getBody(), 95) + ". "
                    : "Thank you for sharing your research dossier and interest in our group. ";

            body = "Dear " + candidate.getFullName() + ",\n\n"
                    + lastMsgNote
                    + (paperTitle != null ? "I reviewed your methodological reflection on \"" + paperTitle + "\"" : "I reviewed your background")
                    + (viva != null ? " alongside your technical viva assessment (" + viva.getOverallScore() + "/100). " : ". ")
                    + "Let us schedule a 20-minute technical discussion next week to review your prior implementation work and scope a concrete starter milestone"
                    + (projectTitle != null ? " on \"" + projectTitle + "\"." : " in our laboratory.")
                    + "\n\nBest regards,\n" + faculty.getFullName();

            points.add("Literature preparation: " + reads.size() + " paper review(s) logged"
                    + (paperTitle != null ? " including \"" + paperTitle + "\"." : "."));
            points.add(viva != null
                    ? "Technical viva performance: " + viva.getOverallScore() + "/100 (Literature "
                            + Optional.ofNullable(viva.getLiteratureScore()).orElse(viva.getOverallScore())
                            + ", Technical " + Optional.ofNullable(viva.getTechnicalScore()).orElse(viva.getOverallScore()) + ")."
                    : "Candidate has not yet completed the scored AI Viva; consider requesting a short technical task.");
            points.add(lp != null && notBlank(lp.getCgpa())
                    ? "Academic record: CGPA " + lp.getCgpa() + (notBlank(lp.getPublications()) ? " with prior publication experience." : ".")
                    : "Probe hands-on code reproducibility and statistical evaluation habits during the live meeting.");
        }

        return new CopilotDraft(headline, subject, body, points);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Workflow 2: SOP & Programme Fit Critic
    // ──────────────────────────────────────────────────────────────────────────

    @Transactional
    public ApplicationCriticResponse critiqueApplication(ApplicationCriticRequest request) {
        if (request == null || !notBlank(request.targetType()) || request.targetId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "targetType and targetId are required");
        }
        if (!notBlank(request.statementText())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "statementText is required for SOP critique");
        }

        User actor = userService.getCurrentUser();
        String normType = request.targetType().trim().toUpperCase(Locale.ROOT);

        String targetTitle;
        String targetContext;
        String institutionName;
        if ("PROGRAM".equals(normType)) {
            Program p = programRepository.findById(request.targetId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Programme not found"));
            University u = p.getUniversity();
            targetTitle = p.getName();
            institutionName = u != null ? u.getName() : "the host university";
            targetContext = joinNonBlank(" ", p.getName(), p.getDepartment(), p.getType(), institutionName, p.getDescription());
        } else if ("SCHOLARSHIP".equals(normType)) {
            Scholarship s = scholarshipRepository.findById(request.targetId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Scholarship not found"));
            targetTitle = s.getTitle();
            institutionName = notBlank(s.getFunder()) ? s.getFunder() : (notBlank(s.getRegion()) ? s.getRegion() : "host institutions");
            targetContext = joinNonBlank(" ", s.getTitle(), s.getFunder(), s.getLevel(), s.getRegion(), s.getDescription(), s.getEligibility());
        } else {
            throw new ApiException(HttpStatus.BAD_REQUEST, "targetType must be PROGRAM or SCHOLARSHIP");
        }

        Integer remainingCredits = consumeWorkflowCredit(actor);

        int mlReadiness = admissionModel.evaluateBaselinePercent(actor, normType, request.targetId());
        String combinedApplicantText = joinNonBlank(" ", request.statementText(), request.highlightsText());

        // Retrieve matching Faculty & Research Labs via SemanticVectorStoreService
        List<RecommendedLabOrFacultyDto> recommendedLabs = retrieveMatchingFacultyAndLabs(
                combinedApplicantText + " " + targetContext, institutionName);

        // Quantitative rubric signals
        double cosAlign = EmbeddingClient.cosineSimilarity(
                vectorStore.embedQuery256d(combinedApplicantText),
                vectorStore.embedQuery256d(targetContext)
        );
        int wordCount = request.statementText().trim().split("\\s+").length;
        boolean hasQuantMetrics = request.statementText().matches("(?s).*(\\d+%|\\d+\\.\\d+|dataset|ablation|benchmark|doi|published|thesis).*");
        boolean namesInstitutionOrLab = institutionName != null
                && request.statementText().toLowerCase(Locale.ROOT).contains(
                        institutionName.toLowerCase(Locale.ROOT).split(" ")[0]);

        int baseAlignment = Math.max(42, Math.min(96, (int) Math.round(46 + 50 * Math.max(0.0, cosAlign))));
        int baseSpecificity = Math.max(38, Math.min(95,
                45 + (wordCount >= 120 ? 18 : wordCount / 8) + (namesInstitutionOrLab ? 16 : 0) + (hasQuantMetrics ? 12 : 0)));
        int baseEvidence = Math.max(36, Math.min(95,
                44 + (hasQuantMetrics ? 24 : 4) + (notBlank(request.highlightsText()) ? 14 : 0) + Math.min(12, wordCount / 25)));
        int baseOverall = Math.max(40, Math.min(96,
                (int) Math.round(0.35 * baseSpecificity + 0.35 * baseAlignment + 0.30 * baseEvidence)));

        List<String> agentSteps = List.of(
                "Evaluated L2 Logistic Regression admission readiness (" + mlReadiness + "%) for \"" + targetTitle + "\"",
                "Computed 256d semantic vector cosine alignment (" + String.format(Locale.ROOT, "%.2f", cosAlign) + ") between SOP draft and programme rubric",
                "Matched " + recommendedLabs.size() + " real faculty PIs and open research labs via k-NN vector retrieval",
                "Audited statement specificity, empirical evidence density, and drafted a calibrated opening paragraph"
        );

        record CriticDraft(
                int overallScore,
                int specificityScore,
                int alignmentScore,
                int evidenceScore,
                List<String> strengths,
                List<String> revisionActions,
                String polishedOpeningExcerpt
        ) {
        }

        String sysPrompt = "You are a graduate admissions committee SOP critic. Return ONLY valid JSON with keys: "
                + "overallScore (int 0-100), specificityScore (int 0-100), alignmentScore (int 0-100), evidenceScore (int 0-100), "
                + "strengths (array of 3 strings), revisionActions (array of 3 strings), polishedOpeningExcerpt (string). "
                + "Never use em-dashes.";
        String userPrompt = "Target (" + normType + "): " + targetTitle + " at " + institutionName
                + "\nTarget Context: " + truncateClean(targetContext, 500)
                + "\nMatching Labs/Faculty: " + recommendedLabs.stream().map(r -> r.name() + " (" + r.subtitle() + ")").toList()
                + "\nApplicant Statement: " + truncateClean(request.statementText(), 1600)
                + "\nHighlights: " + nullToEmpty(request.highlightsText());

        GatewayOutcome<CriticDraft> outcome = llmGateway.executeStructured(
                sysPrompt,
                userPrompt,
                node -> {
                    List<String> strengths = readStringArray(node.path("strengths"));
                    List<String> actions = readStringArray(node.path("revisionActions"));
                    String opening = cleanText(node.path("polishedOpeningExcerpt").asText(""));
                    if (strengths.isEmpty() || actions.isEmpty() || opening.isBlank()) {
                        return null;
                    }
                    return new CriticDraft(
                            clampScore(node.path("overallScore").asInt(baseOverall)),
                            clampScore(node.path("specificityScore").asInt(baseSpecificity)),
                            clampScore(node.path("alignmentScore").asInt(baseAlignment)),
                            clampScore(node.path("evidenceScore").asInt(baseEvidence)),
                            strengths,
                            actions,
                            opening
                    );
                },
                () -> {
                    List<String> concepts = vectorStore.getEmbeddingClient()
                            .topConceptLabels(vectorStore.embedQuery256d(combinedApplicantText + " " + targetContext), 2);
                    String focus = concepts.isEmpty() ? "rigorous empirical inquiry" : concepts.get(0).toLowerCase(Locale.ROOT);
                    String namedLab = !recommendedLabs.isEmpty() ? recommendedLabs.get(0).name() : institutionName;

                    List<String> strengths = new ArrayList<>();
                    strengths.add("Demonstrates clear motivation toward " + focus + " with 256d topical cosine alignment of "
                            + String.format(Locale.ROOT, "%.2f", cosAlign) + ".");
                    if (hasQuantMetrics) {
                        strengths.add("Includes concrete quantitative or methodological proof points rather than purely narrative claims.");
                    } else {
                        strengths.add("Establishes a coherent intellectual trajectory leading toward graduate study in " + targetTitle + ".");
                    }
                    strengths.add("Calibrated L2 Logistic Regression baseline readiness stands at " + mlReadiness + "% for this target.");

                    List<String> revisions = new ArrayList<>();
                    if (!namesInstitutionOrLab) {
                        revisions.add("Explicitly name \"" + institutionName + "\" and cite how your research question connects to " + namedLab + ".");
                    } else {
                        revisions.add("Sharpen the paragraph linking your prior methodology to specific faculty labs such as " + namedLab + ".");
                    }
                    if (!hasQuantMetrics) {
                        revisions.add("Replace broad adjectives with measurable outcomes (dataset scale, error reduction, benchmark metrics, or thesis deliverables).");
                    } else {
                        revisions.add("State one falsifiable research problem you aim to investigate during your first two semesters in " + targetTitle + ".");
                    }
                    if (wordCount < 140) {
                        revisions.add("Expand the technical methodology section (currently " + wordCount + " words) to detail your independent contribution on past projects.");
                    } else {
                        revisions.add("Tighten opening sentences so your research thesis appears within the first 60 words.");
                    }

                    String opening = "Motivated by the challenge of advancing " + focus
                            + " under real-world constraints, I am applying to " + targetTitle
                            + " at " + institutionName
                            + " to investigate scalable, empirically grounded methodologies alongside researchers such as "
                            + namedLab + ".";

                    return new CriticDraft(baseOverall, baseSpecificity, baseAlignment, baseEvidence, strengths, revisions, opening);
                }
        );

        CriticDraft c = outcome.payload();
        return new ApplicationCriticResponse(
                outcome.providerUsed(),
                agentSteps,
                c.overallScore(),
                c.specificityScore(),
                c.alignmentScore(),
                c.evidenceScore(),
                mlReadiness,
                recommendedLabs,
                c.strengths(),
                c.revisionActions(),
                c.polishedOpeningExcerpt(),
                remainingCredits
        );
    }

    private List<RecommendedLabOrFacultyDto> retrieveMatchingFacultyAndLabs(String query, String institutionName) {
        List<VectorSearchHit> hits = vectorStore.knnSearch(query, Set.of("FACULTY", "RESEARCH"), 24);
        String instLower = institutionName != null ? institutionName.toLowerCase(Locale.ROOT) : "";

        List<RecommendedLabOrFacultyDto> prioritized = new ArrayList<>();
        List<RecommendedLabOrFacultyDto> secondary = new ArrayList<>();
        for (VectorSearchHit hit : hits) {
            RecommendedLabOrFacultyDto dto = new RecommendedLabOrFacultyDto(
                    hit.entry().title(),
                    hit.entry().subtitle(),
                    hit.entry().route()
            );
            String subLower = hit.entry().subtitle() != null ? hit.entry().subtitle().toLowerCase(Locale.ROOT) : "";
            if (!instLower.isBlank() && (subLower.contains(instLower)
                    || firstDistinctiveTokenMatch(subLower, instLower))) {
                prioritized.add(dto);
            } else {
                secondary.add(dto);
            }
        }
        List<RecommendedLabOrFacultyDto> merged = new ArrayList<>(prioritized);
        for (RecommendedLabOrFacultyDto s : secondary) {
            if (merged.size() >= 4) break;
            merged.add(s);
        }
        return merged.size() <= 4 ? merged : merged.subList(0, 4);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Workflow 3: Technical Grant Due-Diligence & Milestone Auditor
    // ──────────────────────────────────────────────────────────────────────────

    @Transactional
    public GrantDiligenceResponse auditGrantDiligence(GrantDiligenceRequest request) {
        if (request == null || request.campaignId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "campaignId is required");
        }
        User actor = userService.getCurrentUser();
        FundingCampaign campaign = fundingCampaignRepository.findById(request.campaignId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Funding campaign not found"));

        Integer remainingCredits = consumeWorkflowCredit(actor);

        List<BudgetItemDto> budgets = parseJsonList(campaign.getBudgetBreakdownJson(), new TypeReference<>() {});
        List<MilestoneItemDto> milestones = parseJsonList(campaign.getMilestonesJson(), new TypeReference<>() {});

        BigDecimal goal = campaign.getGoalAmountUsd() != null ? campaign.getGoalAmountUsd() : BigDecimal.ZERO;
        BigDecimal allocated = budgets.stream()
                .map(BudgetItemDto::amountUsd)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<SimilarEntityItemDto> similar = vectorStore.similarToEntity("FUNDING", campaign.getId(), 3);
        List<ComparableCampaignDto> comparables = similar.stream()
                .map(s -> new ComparableCampaignDto(s.entityId(), s.title(), s.matchPercent(), s.route()))
                .toList();

        boolean hasMethod = notBlank(campaign.getMethodologyDisclosure());
        boolean hasEthics = notBlank(campaign.getEthicsAndRisksDisclosure());
        boolean hasPrelim = notBlank(campaign.getPreliminaryFindings());
        boolean hasRepo = notBlank(campaign.getDataRepoUrl());
        boolean budgetMatchesGoal = goal.compareTo(BigDecimal.ZERO) > 0
                && allocated.subtract(goal).abs().compareTo(new BigDecimal("1.00")) <= 0;

        int verifiability = Math.max(25, Math.min(98,
                campaign.getDisclosureScore()
                        + (budgetMatchesGoal ? 6 : -6)
                        + (milestones.size() >= 2 ? 4 : -5)));

        String budgetNote;
        if (budgets.isEmpty()) {
            budgetNote = "No itemized budget line items uploaded against the $" + goal.stripTrailingZeros().toPlainString()
                    + " goal; request line-item allocation prior to tranche release.";
        } else if (budgetMatchesGoal) {
            budgetNote = "100% reconciled: " + budgets.size() + " itemized line items sum exactly to $"
                    + allocated.stripTrailingZeros().toPlainString() + " of $" + goal.stripTrailingZeros().toPlainString()
                    + " goal under InsightNest's 0% platform fee direct-to-lab structure.";
        } else {
            budgetNote = budgets.size() + " budget items total $" + allocated.stripTrailingZeros().toPlainString()
                    + " against a $" + goal.stripTrailingZeros().toPlainString()
                    + " campaign goal; verify unallocated variance before tranche disbursement.";
        }

        List<String> agentSteps = List.of(
                "Audited 7-pillar disclosure dossier (" + campaign.getDisclosureScore() + "% " + campaign.getDisclosureTier() + ") for \"" + campaign.getTitle() + "\"",
                "Reconciled " + budgets.size() + " budget line items ($" + allocated.stripTrailingZeros().toPlainString() + ") against $" + goal.stripTrailingZeros().toPlainString() + " target",
                "Constructed verification gates across " + milestones.size() + " scheduled lab deliverables",
                "Benchmarked against " + comparables.size() + " cosine k-NN comparable grant campaigns"
        );

        record DiligenceDraft(
                String diligenceVerdict,
                int verifiabilityScore,
                List<String> strengths,
                List<String> riskFlags,
                List<GrantMilestoneCheckDto> milestoneChecks,
                List<String> funderQuestions
        ) {
        }

        String sysPrompt = "You are a scientific grant technical due-diligence auditor. Return ONLY valid JSON with keys: "
                + "diligenceVerdict (string), verifiabilityScore (int 0-100), strengths (array of 3 strings), "
                + "riskFlags (array of 2-3 strings), milestoneChecks (array of objects with milestoneTitle and verificationCheck), "
                + "funderQuestions (array of 3 strings). Never use em-dashes.";
        String userPrompt = "Campaign: " + campaign.getTitle() + " (" + nullToEmpty(campaign.getInstitution()) + ", " + nullToEmpty(campaign.getField()) + ")"
                + "\nGoal USD: " + goal + ", Allocated Budget USD: " + allocated + " across " + budgets.size() + " items"
                + "\nDisclosure Score: " + campaign.getDisclosureScore() + "% (" + campaign.getDisclosureTier() + "), NDA Required: " + campaign.isNdaRequiredForDeepDetails()
                + "\nSummary: " + truncateClean(campaign.getPublicSummary(), 500)
                + "\nMilestones: " + milestones.stream().map(m -> m.title() + ": " + nullToEmpty(m.deliverable())).toList()
                + "\nFocus Area: " + nullToEmpty(request.focusArea());

        GatewayOutcome<DiligenceDraft> outcome = llmGateway.executeStructured(
                sysPrompt,
                userPrompt,
                node -> {
                    String verdict = cleanText(node.path("diligenceVerdict").asText(""));
                    List<String> strengths = readStringArray(node.path("strengths"));
                    List<String> risks = readStringArray(node.path("riskFlags"));
                    List<String> questions = readStringArray(node.path("funderQuestions"));
                    List<GrantMilestoneCheckDto> checks = new ArrayList<>();
                    for (JsonNode mc : node.path("milestoneChecks")) {
                        String mt = cleanText(mc.path("milestoneTitle").asText(""));
                        String vc = cleanText(mc.path("verificationCheck").asText(""));
                        if (!mt.isBlank() && !vc.isBlank()) {
                            checks.add(new GrantMilestoneCheckDto(mt, vc));
                        }
                    }
                    if (verdict.isBlank() || strengths.isEmpty() || checks.isEmpty() || questions.isEmpty()) {
                        return null;
                    }
                    return new DiligenceDraft(
                            verdict,
                            clampScore(node.path("verifiabilityScore").asInt(verifiability)),
                            strengths,
                            risks.isEmpty() ? List.of("Monitor timeline slippage across procurement and data collection phases.") : risks,
                            checks,
                            questions
                    );
                },
                () -> {
                    String verdict = verifiability >= 80
                            ? "Strong Technical Verifiability (Tranche-Ready)"
                            : (verifiability >= 60 ? "Conditionally Ready (Milestone Gate Recommended)" : "Preliminary Stage (Additional Disclosure Needed)");

                    List<String> strengths = new ArrayList<>();
                    if (notBlank(campaign.getPublicSummary())) {
                        strengths.add("Clear scientific problem framing anchored at "
                                + (notBlank(campaign.getInstitution()) ? campaign.getInstitution() : "an active academic laboratory") + ".");
                    }
                    if (budgetMatchesGoal) {
                        strengths.add("Itemized budget reconciles 100% with the $" + goal.stripTrailingZeros().toPlainString() + " funding target.");
                    } else if (!budgets.isEmpty()) {
                        strengths.add("Provides " + budgets.size() + " categorized cost lines with explicit spending rationales.");
                    }
                    if (hasMethod && hasEthics) {
                        strengths.add("Both experimental methodology and IRB/ethics governance pillars are documented.");
                    } else if (hasPrelim || hasRepo) {
                        strengths.add("Includes pilot benchmark evidence or reproducible repository linkage.");
                    }
                    if (strengths.isEmpty()) {
                        strengths.add("Registered under direct institutional PI accountability.");
                    }

                    List<String> risks = new ArrayList<>();
                    if (!budgetMatchesGoal) {
                        risks.add("Itemized budget sum ($" + allocated.stripTrailingZeros().toPlainString() + ") diverges from total goal ($" + goal.stripTrailingZeros().toPlainString() + ").");
                    }
                    if (!hasEthics) {
                        risks.add("Ethics/IRB compliance and failure-mode mitigation statement is not yet populated.");
                    }
                    if (!hasRepo) {
                        risks.add("Data/code repository link is pending; stipulate open artifact archiving or NDA tranche terms.");
                    }
                    if (risks.isEmpty()) {
                        risks.add("Procurement lead times or dataset collection schedules could shift intermediate tranche dates by 2 to 4 weeks.");
                    }

                    List<GrantMilestoneCheckDto> checks = new ArrayList<>();
                    if (!milestones.isEmpty()) {
                        for (MilestoneItemDto m : milestones) {
                            checks.add(new GrantMilestoneCheckDto(
                                    m.title(),
                                    "Verify artifact: " + (notBlank(m.deliverable()) ? cleanText(m.deliverable()) : "Quantitative lab report and spend receipt")
                                            + (m.completed() ? " (Already marked completed; inspect evidence log)." : " prior to releasing next tranche.")
                            ));
                        }
                    } else {
                        checks.add(new GrantMilestoneCheckDto(
                                "Phase 1 Pilot Protocol & Baseline",
                                "Require written experimental protocol, ethics clearance confirmation, and initial benchmark log."
                        ));
                        checks.add(new GrantMilestoneCheckDto(
                                "Phase 2 Validation & Open Artifact Summary",
                                "Require reproducible evaluation metrics and itemized spend reconciliation."
                        ));
                    }

                    List<String> questions = List.of(
                            "What quantitative acceptance threshold determines success for the first funded milestone?",
                            campaign.isNdaRequiredForDeepDetails()
                                    ? "Which experimental benchmarks and IP terms become inspectable immediately upon 1-click Non-Commercial NDA signature?"
                                    : "Will intermediate datasets and evaluation scripts be deposited in a versioned public repository?",
                            notBlank(request.focusArea())
                                    ? "Regarding " + cleanText(request.focusArea()) + ", what contingency plan applies if primary experimental assumptions underperform?"
                                    : "If campaign pledges reach 60% of the total goal, which minimum viable tranche can execute independently?"
                    );

                    return new DiligenceDraft(verdict, verifiability, strengths, risks, checks, questions);
                }
        );

        DiligenceDraft d = outcome.payload();
        return new GrantDiligenceResponse(
                campaign.getId(),
                outcome.providerUsed(),
                agentSteps,
                d.diligenceVerdict(),
                d.verifiabilityScore(),
                budgetNote,
                d.strengths(),
                d.riskFlags(),
                d.milestoneChecks(),
                d.funderQuestions(),
                comparables,
                remainingCredits
        );
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Workflow 4A: Vector-RAG Forum Literature Grounding
    // ──────────────────────────────────────────────────────────────────────────

    @Transactional
    public ForumGroundingResponse groundForumThread(ForumGroundingRequest request) {
        if (request == null || request.threadId() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "threadId is required");
        }
        User actor = userService.getCurrentUser();
        ForumThread thread = forumThreadRepository.findById(request.threadId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Forum thread not found"));

        Integer remainingCredits = consumeWorkflowCredit(actor);

        List<ForumComment> existingComments = forumCommentRepository.findByThreadIdOrderByCreatedAtAsc(thread.getId());
        String ragQuery = joinNonBlank(" ", thread.getTitle(), thread.getBody(), thread.getTags(), request.draftPerspective());
        float[] queryVec = vectorStore.embedQuery256d(ragQuery);

        record RawArchiveCandidate(
                String entityType,
                Long entityId,
                String title,
                String subtitle,
                String route,
                double cosine
        ) {
        }
        List<RawArchiveCandidate> candidates = new ArrayList<>();

        // 1. LibraryResources from hot vector store
        for (VectorSearchHit hit : vectorStore.knnSearch(ragQuery, Set.of("RESOURCE"), 5)) {
            candidates.add(new RawArchiveCandidate(
                    "RESOURCE",
                    hit.entry().entityId(),
                    hit.entry().title(),
                    hit.entry().subtitle(),
                    hit.entry().route(),
                    hit.cosineSimilarity()
            ));
        }

        // 2. FacultyMaterials (STRICTLY title + venue + DOI + abstract summary ONLY — never contentText)
        for (FacultyMaterial fm : materialRepository.findAll()) {
            if (fm.getId() == null) continue;
            String abstractSafeText = joinNonBlank(" ", fm.getTitle(), fm.getVenue(), fm.getDoi(), fm.getSummary(), fm.getKeyTakeaways());
            double cos = EmbeddingClient.cosineSimilarity(queryVec, vectorStore.embedQuery256d(abstractSafeText));
            if (cos > 0.05) {
                Long facId = fm.getFaculty() != null ? fm.getFaculty().getId() : null;
                String route = facId != null
                        ? "#/faculty/" + facId + "?openMaterial=" + fm.getId()
                        : "#/faculty";
                String sub = joinNonBlank(" · ",
                        fm.getFaculty() != null ? fm.getFaculty().getFullName() : null,
                        fm.getVenue(),
                        notBlank(fm.getDoi()) ? "DOI: " + fm.getDoi() : null);
                candidates.add(new RawArchiveCandidate(
                        "FACULTY_PAPER",
                        fm.getId(),
                        fm.getTitle(),
                        sub.isBlank() ? "Faculty Reading Material" : sub,
                        route,
                        cos
                ));
            }
        }

        // 3. Community Scholarly BlogPosts
        for (BlogPost bp : blogPostRepository.findAll()) {
            if (bp.getId() == null) continue;
            String blogText = joinNonBlank(" ", bp.getTitle(), bp.getSummary(), bp.getTags(), bp.getInstitution());
            double cos = EmbeddingClient.cosineSimilarity(queryVec, vectorStore.embedQuery256d(blogText));
            if (cos > 0.05) {
                String sub = joinNonBlank(" · ",
                        bp.getAuthor() != null ? bp.getAuthor().getFullName() : "Research Note",
                        bp.getInstitution());
                candidates.add(new RawArchiveCandidate(
                        "BLOG_POST",
                        bp.getId(),
                        bp.getTitle(),
                        sub.isBlank() ? "Lab Research Note" : sub,
                        "#/blogs/" + bp.getId(),
                        cos
                ));
            }
        }

        candidates.sort(Comparator.comparingDouble(RawArchiveCandidate::cosine).reversed());
        List<CitedArchiveSourceDto> citedSources = new ArrayList<>();
        int maxSources = Math.min(4, candidates.size());
        for (int i = 0; i < maxSources; i++) {
            RawArchiveCandidate c = candidates.get(i);
            citedSources.add(new CitedArchiveSourceDto(
                    i + 1,
                    c.entityType(),
                    c.entityId(),
                    c.title(),
                    c.subtitle(),
                    c.route(),
                    SemanticVectorStoreService.calibrateSimilarityPercent(c.cosine())
            ));
        }

        List<String> agentSteps = List.of(
                "Encoded thread \"" + thread.getTitle() + "\" (" + existingComments.size() + " existing replies) into 256d semantic query space",
                "Executed Vector-RAG across Library Resources, Faculty DOI Abstracts, and Lab Research Notes",
                "Ranked top " + citedSources.size() + " archive sources for inline [1]..[" + Math.max(1, citedSources.size()) + "] scholarly citation",
                "Synthesized peer-review-grade discussion reply and methodological verification checklist"
        );

        record GroundedReplyDraft(String synthesizedReply, List<String> methodologicalChecklist) {
        }

        String sysPrompt = "You are an academic research forum contributor grounding replies in retrieved archive literature. "
                + "Return ONLY valid JSON with keys: synthesizedReply (string citing [1], [2] inline) and "
                + "methodologicalChecklist (array of 3 strings). Never use em-dashes.";
        String userPrompt = "Thread Title: " + thread.getTitle()
                + "\nThread Body: " + truncateClean(thread.getBody(), 900)
                + "\nAuthor Perspective: " + nullToEmpty(request.draftPerspective())
                + "\nRetrieved Sources:\n"
                + citedSources.stream()
                        .map(s -> "[" + s.index() + "] " + s.title() + " (" + s.subtitle() + ") - " + s.similarityPercent() + "% match")
                        .reduce((a, b) -> a + "\n" + b)
                        .orElse("None");

        GatewayOutcome<GroundedReplyDraft> outcome = llmGateway.executeStructured(
                sysPrompt,
                userPrompt,
                node -> {
                    String reply = cleanText(node.path("synthesizedReply").asText(""));
                    List<String> checklist = readStringArray(node.path("methodologicalChecklist"));
                    if (reply.isBlank() || checklist.isEmpty()) {
                        return null;
                    }
                    return new GroundedReplyDraft(reply, checklist);
                },
                () -> {
                    StringBuilder reply = new StringBuilder();
                    reply.append("Addressing the methodological question in **").append(thread.getTitle()).append("**, ");
                    if (notBlank(request.draftPerspective())) {
                        reply.append("building on the perspective regarding ")
                                .append(truncateClean(request.draftPerspective(), 120)).append(", ");
                    }
                    reply.append("it helps to separate experimental design assumptions from evaluation artifacts.\n\n");

                    if (!citedSources.isEmpty()) {
                        CitedArchiveSourceDto s1 = citedSources.get(0);
                        reply.append("1. **Literature Baseline:** Archive work on *").append(s1.title())
                                .append("* [1] provides a directly relevant baseline (")
                                .append(s1.similarityPercent()).append("% semantic alignment) for structuring your protocol and framing control comparisons.\n");
                        if (citedSources.size() >= 2) {
                            CitedArchiveSourceDto s2 = citedSources.get(1);
                            reply.append("2. **Complementary Evidence:** Cross-checking against *").append(s2.title())
                                    .append("* [2] highlights boundary conditions and domain-specific calibration choices worth testing before drawing causal conclusions.\n");
                        }
                    } else {
                        reply.append("1. **Controlled Baseline:** Establish a simple, reproducible non-parametric or linear baseline before increasing model complexity.\n");
                    }
                    reply.append("\nReporting confidence intervals across multiple random seeds or stratified splits will make the comparison substantially stronger.");

                    List<String> checklist = List.of(
                            "Verify train/validation/test split hygiene (temporal or group stratification to prevent leakage).",
                            !citedSources.isEmpty()
                                    ? "Compare evaluation metrics directly against the protocol in [" + citedSources.get(0).index() + "] " + truncateClean(citedSources.get(0).title(), 60) + "."
                                    : "Document exact preprocessing, sample filtering criteria, and hyperparameter search bounds.",
                            "Report uncertainty bounds (standard error or bootstrap intervals) alongside point estimates."
                    );
                    return new GroundedReplyDraft(reply.toString(), checklist);
                }
        );

        GroundedReplyDraft d = outcome.payload();
        return new ForumGroundingResponse(
                thread.getId(),
                outcome.providerUsed(),
                agentSteps,
                d.synthesizedReply(),
                d.methodologicalChecklist(),
                citedSources,
                remainingCredits
        );
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Workflow 4B: Reviewer Point-by-Point Rebuttal Matrix
    // ──────────────────────────────────────────────────────────────────────────

    @Transactional
    public RebuttalMatrixResponse buildRebuttalMatrix(RebuttalMatrixRequest request) {
        if (request == null || !notBlank(request.manuscriptTitle()) || !notBlank(request.reviewerComments())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "manuscriptTitle and reviewerComments are required");
        }
        User actor = userService.getCurrentUser();
        Integer remainingCredits = consumeWorkflowCredit(actor);

        List<String> parsedPoints = segmentReviewerComments(request.reviewerComments());
        String venue = notBlank(request.targetVenue()) ? request.targetVenue().trim() : "the target journal/conference";

        List<String> agentSteps = List.of(
                "Segmented raw peer-review decision letter into " + parsedPoints.size() + " discrete reviewer concerns",
                "Classified each critique by methodological severity (Major Methodological, Empirical/Baseline, Clarity)",
                "Drafted diplomatic, evidence-backed author responses and concrete manuscript diff actions",
                "Compiled Associate Editor / Area Chair revision cover letter for \"" + request.manuscriptTitle().trim() + "\""
        );

        String sysPrompt = "You are a senior academic co-author drafting a peer-review point-by-point rebuttal matrix. "
                + "Return ONLY valid JSON with keys: executiveSummary (string), rows (array of objects with pointId, "
                + "reviewerConcern, severity, diplomaticResponse, manuscriptChange), and coverNoteToEditor (string). "
                + "Never use em-dashes.";
        String userPrompt = "Manuscript Title: " + request.manuscriptTitle().trim()
                + "\nTarget Venue: " + venue
                + "\nAbstract: " + nullToEmpty(request.abstractText())
                + "\nParsed Reviewer Points:\n"
                + parsedPoints.stream().reduce((a, b) -> a + "\n- " + b).orElse(request.reviewerComments());

        GatewayOutcome<RebuttalDraft> outcome = llmGateway.executeStructured(
                sysPrompt,
                userPrompt,
                node -> {
                    String summary = cleanText(node.path("executiveSummary").asText(""));
                    String cover = cleanText(node.path("coverNoteToEditor").asText(""));
                    List<RebuttalRowDto> rows = new ArrayList<>();
                    for (JsonNode r : node.path("rows")) {
                        String pid = cleanText(r.path("pointId").asText(""));
                        String concern = cleanText(r.path("reviewerConcern").asText(""));
                        String sev = cleanText(r.path("severity").asText("Methodological"));
                        String resp = cleanText(r.path("diplomaticResponse").asText(""));
                        String change = cleanText(r.path("manuscriptChange").asText(""));
                        if (!concern.isBlank() && !resp.isBlank()) {
                            rows.add(new RebuttalRowDto(
                                    pid.isBlank() ? "R1." + (rows.size() + 1) : pid,
                                    concern,
                                    sev,
                                    resp,
                                    change.isBlank() ? "Updated relevant manuscript section and table captions." : change
                            ));
                        }
                    }
                    if (summary.isBlank() || rows.isEmpty() || cover.isBlank()) {
                        return null;
                    }
                    return new RebuttalDraft(summary, rows, cover);
                },
                () -> buildGroundedRebuttalDraft(request.manuscriptTitle().trim(), venue, parsedPoints)
        );

        RebuttalDraft d = outcome.payload();
        return new RebuttalMatrixResponse(
                outcome.providerUsed(),
                agentSteps,
                d.executiveSummary(),
                d.rows(),
                d.coverNoteToEditor(),
                remainingCredits
        );
    }

    private record RebuttalDraft(
            String executiveSummary,
            List<RebuttalRowDto> rows,
            String coverNoteToEditor
    ) {
    }

    private RebuttalDraft buildGroundedRebuttalDraft(String title, String venue, List<String> points) {
        List<RebuttalRowDto> rows = new ArrayList<>(points.size());
        for (int i = 0; i < points.size(); i++) {
            String rawPoint = cleanText(points.get(i));
            String lower = rawPoint.toLowerCase(Locale.ROOT);
            String pointId = "R1." + (i + 1);
            String severity;
            String response;
            String action;

            if (lower.contains("baseline") || lower.contains("ablation") || lower.contains("compar") || lower.contains("experiment") || lower.contains("dataset")) {
                severity = "Major Empirical";
                response = "We thank the reviewer for highlighting this empirical comparison. We have expanded our experimental evaluation to include controlled ablations and matched baseline runs under identical hyperparameter and split budgets, confirming that the primary findings hold.";
                action = "Section 4 (Experimental Evaluation) & New Ablation Table: Added controlled baseline comparisons with 95% confidence intervals.";
            } else if (lower.contains("assumption") || lower.contains("proof") || lower.contains("theor") || lower.contains("method") || lower.contains("bias") || lower.contains("leak")) {
                severity = "Major Methodological";
                response = "We appreciate this rigorous methodological observation. We have formalized the underlying modeling assumptions, clarified boundary conditions where the estimator applies, and verified sensitivity across edge regimes.";
                action = "Section 3 (Methodology) & Limitations: Added explicit scope conditions and sensitivity verification.";
            } else if (lower.contains("stat") || lower.contains("significan") || lower.contains("variance") || lower.contains("seed") || lower.contains("metric")) {
                severity = "Statistical Rigor";
                response = "Thank you for pointing out the need for stronger uncertainty reporting. We re-evaluated all primary configurations across multiple independent seeds and now report dispersion alongside paired significance checks.";
                action = "Results Tables & Appendix: Added multi-seed standard deviations and statistical test protocols.";
            } else {
                severity = "Clarity & Exposition";
                response = "We thank the reviewer for this constructive suggestion. We have revised the exposition, tightened notation consistency, and added related references to improve readability.";
                action = "Section 1-2 & Related Work: Clarified terminology, notation table, and figure captions.";
            }

            rows.add(new RebuttalRowDto(
                    pointId,
                    truncateClean(rawPoint, 220),
                    severity,
                    response,
                    action
            ));
        }

        String summary = "Structured " + rows.size() + "-point revision roadmap for \"" + title
                + "\" addressing empirical baselines, methodological scope conditions, and exposition clarity for " + venue + ".";
        String coverNote = "Dear Handling Editor and Reviewers,\n\n"
                + "We sincerely thank you for the constructive evaluation of our manuscript, \"" + title + "\", submitted to " + venue + ". "
                + "We have addressed all " + rows.size() + " reviewer comments point-by-point below, incorporating expanded empirical comparisons, "
                + "explicit methodological scope statements, and clarified presentation throughout the revised manuscript.\n\n"
                + "Respectfully submitted,\nThe Authors";

        return new RebuttalDraft(summary, rows, coverNote);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Credit Enforcement & Shared Helpers
    // ──────────────────────────────────────────────────────────────────────────

    private Integer consumeWorkflowCredit(User user) {
        if (user == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        String currentMonth = YearMonth.now(ZoneOffset.UTC).toString();
        UserSubscription sub = subscriptionRepository.findByUser(user).orElseGet(() -> {
            UserSubscription created = new UserSubscription();
            created.setUser(user);
            created.setPlan(SubscriptionPlan.FREE_SCHOLAR);
            created.setBillingCycle(BillingCycle.MONTHLY);
            created.setActive(true);
            created.setAiCreditsUsed(0);
            created.setUsageMonthKey(currentMonth);
            return created;
        });

        if (!currentMonth.equals(sub.getUsageMonthKey())) {
            sub.setAiCreditsUsed(0);
            sub.setUsageMonthKey(currentMonth);
        }

        if (sub.isActive() && sub.getPlan() == SubscriptionPlan.RESEARCHER_PRO) {
            sub.setAiCreditsUsed(sub.getAiCreditsUsed() + 1);
            subscriptionRepository.save(sub);
            return null;
        }

        if (sub.getAiCreditsUsed() >= FREE_MONTHLY_CREDIT_LIMIT) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, FREE_CREDIT_EXHAUSTED_MESSAGE);
        }

        sub.setAiCreditsUsed(sub.getAiCreditsUsed() + 1);
        subscriptionRepository.save(sub);
        return Math.max(0, FREE_MONTHLY_CREDIT_LIMIT - sub.getAiCreditsUsed());
    }

    List<String> segmentReviewerComments(String raw) {
        if (!notBlank(raw)) {
            return List.of();
        }
        String[] lines = raw.trim().split("\\r?\\n");
        List<String> points = new ArrayList<>();
        StringBuilder current = new StringBuilder();

        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) {
                if (!current.isEmpty()) {
                    points.add(current.toString().trim());
                    current.setLength(0);
                }
                continue;
            }
            if (trimmed.matches("(?i)^reviewer\\s*#?\\d+\\s*:?$")) {
                if (!current.isEmpty()) {
                    points.add(current.toString().trim());
                    current.setLength(0);
                }
                continue;
            }
            String stripped = NUMBERED_OR_BULLET_LINE.matcher(trimmed).replaceFirst("").trim();
            boolean startsNewBullet = !stripped.equals(trimmed);
            if (startsNewBullet) {
                if (!current.isEmpty()) {
                    points.add(current.toString().trim());
                    current.setLength(0);
                }
                current.append(stripped);
            } else {
                if (!current.isEmpty()) current.append(' ');
                current.append(trimmed);
            }
        }
        if (!current.isEmpty()) {
            points.add(current.toString().trim());
        }

        // If a single block contains multiple sentences and only 1 point was parsed, split sentences cleanly
        if (points.size() == 1 && points.get(0).length() > 150) {
            String[] sentences = points.get(0).split("(?<=[.?!])\\s+(?=[A-Z])");
            if (sentences.length >= 2) {
                List<String> split = new ArrayList<>();
                for (String s : sentences) {
                    if (s.trim().length() >= 18) {
                        split.add(s.trim());
                    }
                }
                if (split.size() >= 2) {
                    return split.size() <= 8 ? split : split.subList(0, 8);
                }
            }
        }
        List<String> filtered = points.stream().filter(p -> p.length() >= 8).toList();
        if (filtered.isEmpty()) {
            return List.of(raw.trim());
        }
        return filtered.size() <= 8 ? filtered : filtered.subList(0, 8);
    }

    private List<String> parseSectionHeadings(String outlineJson) {
        if (!notBlank(outlineJson)) {
            return List.of();
        }
        try {
            JsonNode root = objectMapper.readTree(outlineJson);
            List<String> out = new ArrayList<>();
            if (root.isArray()) {
                for (JsonNode item : root) {
                    if (item.isTextual()) {
                        out.add(cleanText(item.asText()));
                    } else if (item.isObject()) {
                        String heading = cleanText(item.path("heading").asText(item.path("title").asText("")));
                        if (!heading.isBlank()) out.add(heading);
                    }
                }
            }
            return out.stream().filter(s -> !s.isBlank()).limit(8).toList();
        } catch (Exception ignored) {
            List<String> fallback = new ArrayList<>();
            for (String part : outlineJson.split("[\\r\\n;|]+")) {
                String c = cleanText(part);
                if (!c.isBlank()) fallback.add(c);
            }
            return fallback.stream().limit(8).toList();
        }
    }

    private <T> List<T> parseJsonList(String json, TypeReference<List<T>> typeRef) {
        if (!notBlank(json)) {
            return List.of();
        }
        try {
            List<T> parsed = objectMapper.readValue(json, typeRef);
            return parsed != null ? parsed : List.of();
        } catch (Exception ex) {
            return List.of();
        }
    }

    private static List<String> readStringArray(JsonNode node) {
        if (node == null || !node.isArray()) {
            return List.of();
        }
        LinkedHashSet<String> items = new LinkedHashSet<>();
        for (JsonNode el : node) {
            String t = cleanText(el.asText(""));
            if (!t.isBlank()) {
                items.add(t);
            }
        }
        return new ArrayList<>(items);
    }

    private static boolean firstDistinctiveTokenMatch(String candidateLower, String instLower) {
        Set<String> generic = Set.of("university", "of", "the", "institute", "college", "technology", "national");
        for (String tok : instLower.split("\\s+")) {
            if (tok.length() >= 4 && !generic.contains(tok) && candidateLower.contains(tok)) {
                return true;
            }
        }
        return false;
    }

    private static int clampScore(int v) {
        return Math.max(1, Math.min(100, v));
    }

    private static String cleanText(String s) {
        if (s == null) return "";
        return s.replace("—", " - ").replace("–", "-").trim();
    }

    private static String truncateClean(String s, int maxLen) {
        String c = cleanText(s);
        if (c.length() <= maxLen) return c;
        return c.substring(0, maxLen - 3).trim() + "...";
    }

    private static String joinNonBlank(String sep, String... parts) {
        List<String> valid = new ArrayList<>();
        for (String p : parts) {
            if (notBlank(p)) {
                valid.add(cleanText(p));
            }
        }
        return String.join(sep, valid);
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : cleanText(s);
    }
}

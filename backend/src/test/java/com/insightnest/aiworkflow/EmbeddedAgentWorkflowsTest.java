package com.insightnest.aiworkflow;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.agent.llm.AgentLlmProperties;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.LlmException;
import com.insightnest.agent.llm.OllamaChatModel;
import com.insightnest.agent.llm.OpenAiChatModel;
import com.insightnest.aiworkflow.dto.ApplicationCriticRequest;
import com.insightnest.aiworkflow.dto.ApplicationCriticResponse;
import com.insightnest.aiworkflow.dto.CorrespondenceCopilotRequest;
import com.insightnest.aiworkflow.dto.CorrespondenceCopilotResponse;
import com.insightnest.aiworkflow.dto.ForumGroundingRequest;
import com.insightnest.aiworkflow.dto.ForumGroundingResponse;
import com.insightnest.aiworkflow.dto.GrantDiligenceRequest;
import com.insightnest.aiworkflow.dto.GrantDiligenceResponse;
import com.insightnest.aiworkflow.dto.PaperSynthesisRequest;
import com.insightnest.aiworkflow.dto.PaperSynthesisResponse;
import com.insightnest.aiworkflow.dto.RebuttalMatrixRequest;
import com.insightnest.aiworkflow.dto.RebuttalMatrixResponse;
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
import com.insightnest.forum.ForumCommentRepository;
import com.insightnest.forum.ForumThread;
import com.insightnest.forum.ForumThreadRepository;
import com.insightnest.funding.DisclosureTier;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.messaging.Conversation;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.ml.AdmissionLikelihoodModel;
import com.insightnest.ml.vector.EmbeddingClient;
import com.insightnest.ml.vector.SemanticVectorStoreService;
import com.insightnest.ml.vector.VectorDocumentRepository;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.resource.LibraryResource;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.subscription.SubscriptionPlan;
import com.insightnest.subscription.UserSubscription;
import com.insightnest.subscription.UserSubscriptionRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmbeddedAgentWorkflowsTest {

    @Mock private GeminiChatModel geminiChatModel;
    @Mock private OpenAiChatModel openAiChatModel;
    @Mock private OllamaChatModel ollamaChatModel;
    @Mock private VectorDocumentRepository vectorRepository;
    @Mock private UniversityRepository universityRepository;
    @Mock private ProgramRepository programRepository;
    @Mock private UserRepository userRepository;
    @Mock private FacultyProfileRepository facultyProfileRepository;
    @Mock private LearnerProfileRepository learnerProfileRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private ScholarshipRepository scholarshipRepository;
    @Mock private FundingCampaignRepository fundingCampaignRepository;
    @Mock private LibraryResourceRepository libraryResourceRepository;
    @Mock private AcademicVenueRepository academicVenueRepository;
    @Mock private FacultyMaterialRepository materialRepository;
    @Mock private FacultyMaterialReadRepository materialReadRepository;
    @Mock private FacultyInterviewSessionRepository interviewSessionRepository;
    @Mock private ConversationRepository conversationRepository;
    @Mock private ConversationMessageRepository conversationMessageRepository;
    @Mock private ForumThreadRepository forumThreadRepository;
    @Mock private ForumCommentRepository forumCommentRepository;
    @Mock private BlogPostRepository blogPostRepository;
    @Mock private UserSubscriptionRepository subscriptionRepository;
    @Mock private UserService userService;

    private ObjectMapper objectMapper;
    private SemanticVectorStoreService vectorStore;
    private AgenticLlmGateway llmGateway;
    private EmbeddedAgentWorkflowService workflowService;
    private User learner;
    private User faculty;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        AgentLlmProperties props = new AgentLlmProperties();
        EmbeddingClient embeddingClient = new EmbeddingClient(objectMapper, props, false);

        vectorStore = new SemanticVectorStoreService(
                vectorRepository,
                embeddingClient,
                universityRepository,
                programRepository,
                userRepository,
                facultyProfileRepository,
                researchProjectRepository,
                scholarshipRepository,
                fundingCampaignRepository,
                libraryResourceRepository,
                academicVenueRepository
        );

        AdmissionLikelihoodModel admissionModel = new AdmissionLikelihoodModel(
                vectorStore,
                programRepository,
                scholarshipRepository,
                learnerProfileRepository,
                subscriptionRepository,
                userService
        );

        llmGateway = new AgenticLlmGateway(geminiChatModel, openAiChatModel, ollamaChatModel, props, objectMapper);

        workflowService = new EmbeddedAgentWorkflowService(
                llmGateway,
                vectorStore,
                admissionModel,
                subscriptionRepository,
                userService,
                userRepository,
                materialRepository,
                materialReadRepository,
                interviewSessionRepository,
                facultyProfileRepository,
                learnerProfileRepository,
                conversationRepository,
                conversationMessageRepository,
                programRepository,
                scholarshipRepository,
                researchProjectRepository,
                fundingCampaignRepository,
                forumThreadRepository,
                forumCommentRepository,
                blogPostRepository,
                objectMapper
        );

        learner = new User();
        ReflectionTestUtils.setField(learner, "id", 10L);
        learner.setFullName("Nusrat Jahan");
        learner.setRoles(Set.of(Role.LEARNER));

        faculty = new User();
        ReflectionTestUtils.setField(faculty, "id", 20L);
        faculty.setFullName("Prof. Dr. Farhan Rahman");
        faculty.setRoles(Set.of(Role.FACULTY));
    }

    @Test
    void paperSynthesisNeverLeaksVerbatimPrivateContentTextAndLinksKnnResources() throws Exception {
        LibraryResource lib1 = new LibraryResource();
        ReflectionTestUtils.setField(lib1, "id", 90L);
        lib1.setTitle("Benchmarking Neural Transformer Calibration");
        lib1.setField("Machine Learning");
        lib1.setAuthor("A. Researcher");
        lib1.setDescription("Calibration and uncertainty estimation for deep neural transformers.");
        lib1.setPublicAccess(true);

        when(libraryResourceRepository.findAll()).thenReturn(List.of(lib1));
        vectorStore.rebuildIndex();

        String secretFullTextSentinel = "PRIVATE_PDF_VERBATIM_SENTINEL_998123_NEVER_EXPOSE";
        FacultyMaterial mat = new FacultyMaterial();
        ReflectionTestUtils.setField(mat, "id", 7L);
        mat.setFaculty(faculty);
        mat.setTitle("Distribution-Shift Robust Neural Transformers");
        mat.setVenue("ICML");
        mat.setPublicationYear(2025);
        mat.setDoi("10.5555/icml.2025.007");
        mat.setSummary("Studies out-of-distribution calibration in transformer architectures.");
        mat.setKeyTakeaways("Spectral normalization stabilizes OOD confidence intervals.");
        mat.setSectionOutlineJson("[\"1. Introduction\",\"2. Spectral Calibration\",\"3. OOD Benchmarks\",\"4. Limitations\"]");
        mat.setContentText("Full private manuscript body: " + secretFullTextSentinel);

        UserSubscription sub = new UserSubscription();
        sub.setUser(learner);
        sub.setPlan(SubscriptionPlan.FREE_SCHOLAR);
        sub.setActive(true);
        sub.setAiCreditsUsed(0);
        sub.setUsageMonthKey(YearMonth.now(ZoneOffset.UTC).toString());

        when(userService.getCurrentUser()).thenReturn(learner);
        when(materialRepository.findById(7L)).thenReturn(Optional.of(mat));
        when(subscriptionRepository.findByUser(learner)).thenReturn(Optional.of(sub));

        PaperSynthesisResponse res = workflowService.synthesizePaper(new PaperSynthesisRequest(7L));

        assertEquals(7L, res.materialId());
        assertEquals(AgenticLlmGateway.FALLBACK_PROVIDER, res.providerUsed());
        assertEquals(4, res.remainingCredits());
        assertFalse(res.keyAssumptions().isEmpty());
        assertFalse(res.vulnerableEdgeCases().isEmpty());
        assertFalse(res.vivaPrepQuestions().isEmpty());
        assertFalse(res.relatedLibraryResources().isEmpty());

        String serialized = objectMapper.writeValueAsString(res);
        assertFalse(serialized.contains(secretFullTextSentinel),
                "Paper synthesis must NEVER leak verbatim private PDF contentText!");
        assertFalse(serialized.contains("—"), "Synthesized scholarly text must contain zero em-dashes");
    }

    @Test
    void freeScholarFiveCreditMonthlyCapThrows402WhileResearcherProIsUnlimited() {
        UserSubscription sub = new UserSubscription();
        sub.setUser(learner);
        sub.setPlan(SubscriptionPlan.FREE_SCHOLAR);
        sub.setActive(true);
        sub.setAiCreditsUsed(0);
        sub.setUsageMonthKey(YearMonth.now(ZoneOffset.UTC).toString());

        when(userService.getCurrentUser()).thenReturn(learner);
        when(subscriptionRepository.findByUser(learner)).thenReturn(Optional.of(sub));

        RebuttalMatrixRequest req = new RebuttalMatrixRequest(
                "Hydrological Flood Forecasting via Graph Transformers",
                "Forecasting river levels across monsoon basins.",
                "Water Resources Research",
                "1. Compare against a classical ARIMA hydrological baseline.\n2. Report multi-seed variance across dry and monsoon seasons."
        );

        for (int i = 1; i <= 5; i++) {
            RebuttalMatrixResponse res = workflowService.buildRebuttalMatrix(req);
            assertEquals(5 - i, res.remainingCredits());
            assertEquals(2, res.rows().size());
        }

        // 6th call on Free Scholar must throw 402 PAYMENT_REQUIRED with exact upgrade prompt
        ApiException ex = assertThrows(ApiException.class, () -> workflowService.buildRebuttalMatrix(req));
        assertEquals(HttpStatus.PAYMENT_REQUIRED, ex.getStatus());
        assertEquals(EmbeddedAgentWorkflowService.FREE_CREDIT_EXHAUSTED_MESSAGE, ex.getMessage());

        // Switching to Researcher Pro immediately grants unlimited workflows (remainingCredits == null)
        sub.setPlan(SubscriptionPlan.RESEARCHER_PRO);
        RebuttalMatrixResponse proRes = workflowService.buildRebuttalMatrix(req);
        assertNull(proRes.remainingCredits(), "Researcher Pro must have unlimited AI workflows (remainingCredits == null)");
        assertFalse(proRes.coverNoteToEditor().isBlank());
    }

    @Test
    void correspondenceCopilotAndApplicationCriticGroundInRealEntitiesAndScores() {
        UserSubscription proSub = new UserSubscription();
        proSub.setUser(learner);
        proSub.setPlan(SubscriptionPlan.RESEARCHER_PRO);
        proSub.setActive(true);

        FacultyProfile fp = new FacultyProfile();
        fp.setUser(faculty);
        fp.setDepartment("Department of Computer Science");
        fp.setResearchInterests("Neural Transformers, AI Safety, Multimodal Reasoning");

        ResearchProject labProj = new ResearchProject();
        ReflectionTestUtils.setField(labProj, "id", 31L);
        labProj.setTitle("Verified Multimodal Reasoning Benchmark");
        labProj.setInstitution("University of Oxford");
        labProj.setField("Artificial Intelligence");
        labProj.setCreatedBy(faculty);
        labProj.setStatus(ResearchProjectStatus.OPEN);

        FacultyMaterial mat = new FacultyMaterial();
        ReflectionTestUtils.setField(mat, "id", 8L);
        mat.setFaculty(faculty);
        mat.setTitle("Calibrated Reasoning under Shift");

        FacultyMaterialRead read = new FacultyMaterialRead();
        read.setMaterial(mat);
        read.setReader(learner);
        read.setComprehensionScore(92);

        FacultyInterviewSession viva = new FacultyInterviewSession();
        viva.setCandidate(learner);
        viva.setFaculty(faculty);
        viva.setStatus(InterviewSessionStatus.COMPLETED);
        viva.setOverallScore(89);

        Conversation conv = new Conversation();
        ReflectionTestUtils.setField(conv, "id", 44L);
        conv.setInitiator(learner);
        conv.setRecipient(faculty);
        conv.setSubject("Collaboration Inquiry");

        University oxford = new University();
        ReflectionTestUtils.setField(oxford, "id", 1L);
        oxford.setName("University of Oxford");
        oxford.setRanking(3);

        Program mscCs = new Program();
        ReflectionTestUtils.setField(mscCs, "id", 60L);
        mscCs.setName("MSc in Advanced Computer Science");
        mscCs.setDepartment("Computer Science");
        mscCs.setType("MSc");
        mscCs.setDescription("Deep learning, formal verification, and scalable AI systems.");
        mscCs.setUniversity(oxford);

        LearnerProfile lp = new LearnerProfile();
        lp.setUser(learner);
        lp.setCgpa("3.88");
        lp.setIeltsScore("8.0");
        lp.setEducationHistory("BSc in Computer Science");
        lp.setProjects("Transformer calibration benchmark reducing ECE by 18%");
        lp.setPublications("1 workshop paper on neural calibration");

        when(userRepository.findActiveUsers()).thenReturn(List.of(faculty));
        when(facultyProfileRepository.findAll()).thenReturn(List.of(fp));
        when(researchProjectRepository.findAll()).thenReturn(List.of(labProj));
        vectorStore.rebuildIndex();

        when(userService.getCurrentUser()).thenReturn(learner);
        when(subscriptionRepository.findByUser(learner)).thenReturn(Optional.of(proSub));
        when(userRepository.findById(20L)).thenReturn(Optional.of(faculty));
        when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.of(fp));
        when(learnerProfileRepository.findByUser(learner)).thenReturn(Optional.of(lp));
        when(researchProjectRepository.findByCreatedBy(faculty)).thenReturn(List.of(labProj));
        when(materialReadRepository.findByReaderAndMaterialFaculty(learner, faculty)).thenReturn(List.of(read));
        when(interviewSessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(learner, faculty)).thenReturn(List.of(viva));
        when(conversationRepository.findById(44L)).thenReturn(Optional.of(conv));
        when(conversationMessageRepository.findByConversationOrderBySentAtAsc(conv)).thenReturn(List.of());
        when(programRepository.findById(60L)).thenReturn(Optional.of(mscCs));

        CorrespondenceCopilotResponse outreach = workflowService.correspondenceCopilot(
                new CorrespondenceCopilotRequest("CANDIDATE_OUTREACH", 20L, 44L, "OOD calibration ablations"));
        assertTrue(outreach.draftedMessage().contains("Calibrated Reasoning under Shift"));
        assertTrue(outreach.headlineSummary().contains("89/100"));

        ApplicationCriticResponse critic = workflowService.critiqueApplication(new ApplicationCriticRequest(
                "PROGRAM",
                60L,
                "At the University of Oxford, I aim to investigate neural transformer calibration and dataset shift, building on my undergraduate thesis where we reduced expected calibration error by 18% across 4 benchmark datasets.",
                "Published 1 workshop paper; 3.88 CGPA"
        ));
        assertTrue(critic.overallScore() >= 50 && critic.overallScore() <= 100);
        assertTrue(critic.mlReadinessPercent() >= 50);
        assertFalse(critic.recommendedFacultyOrLabs().isEmpty());
        assertFalse(critic.polishedOpeningExcerpt().isBlank());
    }

    @Test
    void grantDiligenceAndForumRagSupportBothLiveGeminiJsonAndResilientFallback() {
        UserSubscription proSub = new UserSubscription();
        proSub.setUser(learner);
        proSub.setPlan(SubscriptionPlan.RESEARCHER_PRO);
        proSub.setActive(true);

        FundingCampaign c1 = new FundingCampaign();
        ReflectionTestUtils.setField(c1, "id", 71L);
        c1.setTitle("Arsenic Sensor Telemetry for Rural Wells");
        c1.setField("Hydrology");
        c1.setInstitution("BUET");
        c1.setGoalAmountUsd(new BigDecimal("12000.00"));
        c1.setPublicSummary("Low-cost electrochemical arsenic sensors across monsoon aquifers.");
        c1.setBudgetBreakdownJson("[{\"category\":\"Sensors\",\"amountUsd\":8000,\"rationale\":\"Field units\"},{\"category\":\"Assays\",\"amountUsd\":4000,\"rationale\":\"ICP-MS validation\"}]");
        c1.setMilestonesJson("[{\"phase\":\"M1\",\"title\":\"Bench Calibration\",\"targetAmountUsd\":6000,\"deliverable\":\"Lab report\",\"completed\":true}]");
        c1.setMethodologyDisclosure("Paired ICP-MS validation.");
        c1.setEthicsAndRisksDisclosure("Community water safety protocol.");
        c1.setDisclosureScore(85);
        c1.setDisclosureTier(DisclosureTier.OPEN_SCIENCE);
        c1.setStatus(FundingCampaignStatus.ACTIVE);

        FundingCampaign c2 = new FundingCampaign();
        ReflectionTestUtils.setField(c2, "id", 72L);
        c2.setTitle("Delta River Salinity Monitoring Network");
        c2.setField("Hydrology");
        c2.setInstitution("University of Dhaka");
        c2.setGoalAmountUsd(new BigDecimal("10000.00"));
        c2.setPublicSummary("Coastal groundwater and monsoon river salinity telemetry.");
        c2.setStatus(FundingCampaignStatus.ACTIVE);

        LibraryResource resDoc = new LibraryResource();
        ReflectionTestUtils.setField(resDoc, "id", 88L);
        resDoc.setTitle("ICP-MS Groundwater Arsenic Protocol");
        resDoc.setField("Hydrology");
        resDoc.setDescription("Field sampling and calibration standards for arsenic groundwater studies.");
        resDoc.setPublicAccess(true);

        BlogPost blog = new BlogPost();
        ReflectionTestUtils.setField(blog, "id", 99L);
        blog.setTitle("Field Lessons from Monsoon Aquifer Sampling");
        blog.setSummary("Practical stratification checks for groundwater arsenic surveys.");
        blog.setBodyMarkdown("Detailed lab note.");
        blog.setAuthor(faculty);

        ForumThread thread = new ForumThread();
        ReflectionTestUtils.setField(thread, "id", 55L);
        thread.setTitle("How to calibrate low-cost groundwater arsenic sensors during monsoon recharge?");
        thread.setBody("Looking for validation baselines against ICP-MS reference measurements.");

        when(fundingCampaignRepository.findAll()).thenReturn(List.of(c1, c2));
        when(libraryResourceRepository.findAll()).thenReturn(List.of(resDoc));
        vectorStore.rebuildIndex();

        when(userService.getCurrentUser()).thenReturn(learner);
        when(subscriptionRepository.findByUser(learner)).thenReturn(Optional.of(proSub));
        when(fundingCampaignRepository.findById(71L)).thenReturn(Optional.of(c1));
        when(forumThreadRepository.findById(55L)).thenReturn(Optional.of(thread));
        when(forumCommentRepository.findByThreadIdOrderByCreatedAtAsc(55L)).thenReturn(List.of());
        when(materialRepository.findAll()).thenReturn(List.of());
        when(blogPostRepository.findAll()).thenReturn(List.of(blog));

        // 1. Simulate live Gemini JSON completion on Grant Diligence
        when(geminiChatModel.isConfigured()).thenReturn(true);
        when(geminiChatModel.complete(anyString(), anyString())).thenReturn("""
                ```json
                {
                  "diligenceVerdict": "Strong Technical Verifiability (Live Gemini Audit)",
                  "verifiabilityScore": 91,
                  "strengths": ["100% reconciled $12,000 budget", "Paired ICP-MS reference protocol"],
                  "riskFlags": ["Sensor biofouling in high-iron wells"],
                  "milestoneChecks": [{"milestoneTitle": "Bench Calibration", "verificationCheck": "Inspect ICP-MS parity table"}],
                  "funderQuestions": ["What is the per-well recalibration interval?"]
                }
                ```
                """);

        GrantDiligenceResponse grantRes = workflowService.auditGrantDiligence(new GrantDiligenceRequest(71L, "Sensor drift"));
        assertTrue(grantRes.providerUsed().startsWith("gemini:"));
        assertEquals(91, grantRes.verifiabilityScore());
        assertFalse(grantRes.comparableCampaigns().isEmpty());
        assertEquals(72L, grantRes.comparableCampaigns().get(0).id());

        // 2. Simulate Gemini HTTP failure on Forum Grounding -> seamless fallback to grounded synthesis (200 OK)
        when(geminiChatModel.complete(anyString(), anyString())).thenThrow(new LlmException("Simulated HTTP 429 quota"));

        ForumGroundingResponse forumRes = workflowService.groundForumThread(
                new ForumGroundingRequest(55L, "Include seasonal stratification"));
        assertEquals(AgenticLlmGateway.FALLBACK_PROVIDER, forumRes.providerUsed());
        assertFalse(forumRes.citedSources().isEmpty());
        assertTrue(forumRes.synthesizedReply().contains("[1]"));
        assertFalse(forumRes.methodologicalChecklist().isEmpty());
    }
}

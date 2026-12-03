package com.insightnest.faculty;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.LlmException;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.InterviewReplyRequest;
import com.insightnest.faculty.dto.InterviewSessionResponse;
import com.insightnest.faculty.dto.MarkMaterialReadRequest;
import com.insightnest.faculty.dto.MissingMaterialDto;
import com.insightnest.faculty.dto.StartInterviewRequest;
import com.insightnest.messaging.Conversation;
import com.insightnest.messaging.ConversationMessage;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.messaging.MessagingService;
import com.insightnest.messaging.dto.ConversationSummaryResponse;
import com.insightnest.messaging.dto.NewConversationRequest;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FacultyGateAndInterviewServiceTest {

    @Mock
    private FacultyMaterialRepository materialRepository;
    @Mock
    private FacultyMaterialReadRepository readRepository;
    @Mock
    private FacultyInterviewSessionRepository sessionRepository;
    @Mock
    private FacultyInterviewTurnRepository turnRepository;
    @Mock
    private FacultyProfileRepository facultyProfileRepository;
    @Mock
    private ResearchProjectRepository researchProjectRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserService userService;
    @Mock
    private GeminiChatModel geminiChatModel;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private ConversationRepository conversationRepository;
    @Mock
    private ConversationMessageRepository conversationMessageRepository;

    private FacultyGateService gateService;
    private FacultyInterviewService interviewService;
    private MessagingService messagingService;

    private User learner;
    private User faculty;
    private User admin;
    private FacultyProfile facultyProfile;
    private FacultyMaterial paper1;
    private FacultyMaterial labGuide;
    private ResearchProject project1;

    @BeforeEach
    void setUp() {
        gateService = new FacultyGateService(
                materialRepository,
                readRepository,
                userRepository,
                userService,
                eventPublisher
        );
        interviewService = new FacultyInterviewService(
                sessionRepository,
                turnRepository,
                materialRepository,
                facultyProfileRepository,
                researchProjectRepository,
                gateService,
                userService,
                geminiChatModel,
                new ObjectMapper(),
                eventPublisher
        );
        messagingService = new MessagingService(
                conversationRepository,
                conversationMessageRepository,
                userRepository,
                userService,
                eventPublisher,
                gateService
        );

        learner = makeUser(10L, "Maya Rahman", "maya@example.test", Set.of(Role.LEARNER));
        faculty = makeUser(7L, "Dr. Sara Ahmed", "sara@example.test", Set.of(Role.FACULTY));
        admin = makeUser(1L, "Noor Hassan", "noor@example.test", Set.of(Role.ADMIN));

        facultyProfile = new FacultyProfile();
        facultyProfile.setUser(faculty);
        facultyProfile.setDepartment("Department of Computer Science");
        facultyProfile.setExpertise("Trustworthy Machine Learning");
        facultyProfile.setResearchInterests("Concept bottlenecks, calibration under distribution shift, agronomy AI");
        facultyProfile.setBio("Leading the Applied Intelligence Lab.");

        paper1 = makeMaterial(
                101L,
                faculty,
                "Calibrated Concept Bottlenecks for Distribution-Shifted Decision Support",
                FacultyMaterialType.PAPER,
                true,
                "Routes representations through calibrated domain concepts to reduce high-confidence errors under geographic shift.",
                "• Concept bottlenecks with temperature scaling cut high-confidence errors by 41%.\n• Selective abstention improves worst-group reliability.",
                "Real-world deployments in agronomy rarely satisfy i.i.d. assumptions. Our Calibrated Concept Bottleneck Networks output Dirichlet uncertainty estimates and flag out-of-distribution concept failures."
        );
        labGuide = makeMaterial(
                102L,
                faculty,
                "Applied Intelligence Lab Reproducibility Protocol",
                FacultyMaterialType.LAB_GUIDE,
                true,
                "Standards for deterministic baselines, leakage-free splits, and ablation reporting.",
                "• Every hypothesis requires a deterministic baseline and group split.\n• Negative results and ablations carry equal weight.",
                "Our group prioritizes scientific clarity, immutable dataset hashes, and subgroup error reporting before scaling complex architectures."
        );

        project1 = new ResearchProject();
        ReflectionTestUtils.setField(project1, "id", 501L);
        project1.setTitle("Machine learning for climate-resilient agriculture");
        project1.setLab("Applied Intelligence Lab");
        project1.setInstitution("University of Cambridge");
        project1.setField("Artificial Intelligence");
        project1.setRequiredSkills("Python, PyTorch, calibration, statistics");
        project1.setTags("Machine learning, Agriculture, Calibration");
        project1.setStatus(ResearchProjectStatus.OPEN);
        project1.setCreatedBy(faculty);
    }

    // ─── Prerequisite Reading Gate Tests ───────────────────────────────────────

    @Test
    void checkGateLocksUntilAllRequiredMaterialsAreReadAndUnlocksProgressively() {
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(faculty))
                .thenReturn(List.of(paper1, labGuide));

        // Initially 0 read -> locked
        when(readRepository.findByReaderAndMaterialFaculty(learner, faculty)).thenReturn(List.of());
        GateStatusResponse initial = gateService.checkGate(learner, faculty);
        assertFalse(initial.dmUnlocked());
        assertEquals(2, initial.requiredCount());
        assertEquals(0, initial.readCount());
        assertEquals(2, initial.missingMaterials().size());

        // Read 1 of 2 -> still locked with 1 missing
        FacultyMaterialRead read1 = makeRead(paper1, learner, "Interesting calibration analysis");
        when(readRepository.findByReaderAndMaterialFaculty(learner, faculty)).thenReturn(List.of(read1));
        GateStatusResponse partial = gateService.checkGate(learner, faculty);
        assertFalse(partial.dmUnlocked());
        assertEquals(1, partial.readCount());
        assertEquals(1, partial.missingMaterials().size());
        assertEquals(labGuide.getId(), partial.missingMaterials().get(0).id());

        // Read 2 of 2 -> unlocked!
        FacultyMaterialRead read2 = makeRead(labGuide, learner, "Clear reproducibility expectations");
        when(readRepository.findByReaderAndMaterialFaculty(learner, faculty)).thenReturn(List.of(read1, read2));
        GateStatusResponse unlocked = gateService.checkGate(learner, faculty);
        assertTrue(unlocked.dmUnlocked());
        assertEquals(2, unlocked.readCount());
        assertTrue(unlocked.missingMaterials().isEmpty());
    }

    @Test
    void markMaterialReadIsIdempotentAndReturnsUpdatedGateStatus() {
        when(userService.getCurrentUser()).thenReturn(learner);
        when(materialRepository.findById(101L)).thenReturn(Optional.of(paper1));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(faculty))
                .thenReturn(List.of(paper1));

        FacultyMaterialRead savedRead = makeRead(paper1, learner, "First note");
        when(readRepository.findByMaterialAndReader(paper1, learner))
                .thenReturn(Optional.empty())
                .thenReturn(Optional.of(savedRead));
        when(readRepository.save(any(FacultyMaterialRead.class))).thenAnswer(inv -> inv.getArgument(0));
        when(readRepository.findByReaderAndMaterialFaculty(learner, faculty)).thenReturn(List.of(savedRead));

        MarkMaterialReadRequest firstReq = new MarkMaterialReadRequest();
        firstReq.setReflectionNote("First note");
        GateStatusResponse firstStatus = gateService.markMaterialRead(101L, firstReq);
        assertTrue(firstStatus.dmUnlocked());
        assertEquals(1, firstStatus.readCount());

        MarkMaterialReadRequest secondReq = new MarkMaterialReadRequest();
        secondReq.setReflectionNote("Updated reflection after rereading");
        GateStatusResponse secondStatus = gateService.markMaterialRead(101L, secondReq);
        assertTrue(secondStatus.dmUnlocked());
        assertEquals("Updated reflection after rereading", savedRead.getReflectionNote());
        // Audit event fires only on the initial read creation
        verify(eventPublisher, times(1)).publishEvent(any(AuditEvent.class));
    }

    // ─── MessagingService Gate Enforcement Tests ───────────────────────────────

    @Test
    void learnerCannotStartConversationWithFacultyUntilRequiredWorksAreRead() {
        when(userService.getCurrentUser()).thenReturn(learner);
        when(userRepository.findById(faculty.getId())).thenReturn(Optional.of(faculty));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(faculty))
                .thenReturn(List.of(paper1, labGuide));
        when(readRepository.findByReaderAndMaterialFaculty(learner, faculty)).thenReturn(List.of());

        NewConversationRequest req = new NewConversationRequest();
        req.setRecipientId(faculty.getId());
        req.setSubject("Interested in your lab");
        req.setBody("Hello Dr. Ahmed, I would like to collaborate.");

        ApiException ex = assertThrows(ApiException.class, () -> messagingService.startConversation(req));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertTrue(ex.getMessage().contains(paper1.getTitle()));
        assertTrue(ex.getMessage().contains("#/faculty/" + faculty.getId()));
        verify(conversationRepository, never()).save(any());
    }

    @Test
    void learnerCanStartConversationWithFacultyAfterUnlockingReadingGate() {
        when(userService.getCurrentUser()).thenReturn(learner);
        when(userRepository.findById(faculty.getId())).thenReturn(Optional.of(faculty));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(faculty))
                .thenReturn(List.of(paper1, labGuide));
        when(readRepository.findByReaderAndMaterialFaculty(learner, faculty))
                .thenReturn(List.of(makeRead(paper1, learner, null), makeRead(labGuide, learner, null)));
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> {
            Conversation c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 900L);
            return c;
        });
        when(conversationMessageRepository.save(any(ConversationMessage.class))).thenAnswer(inv -> inv.getArgument(0));

        NewConversationRequest req = new NewConversationRequest();
        req.setRecipientId(faculty.getId());
        req.setSubject("Follow-up on Calibrated Concept Bottlenecks");
        req.setBody("Dear Dr. Ahmed, I read both your paper and lab guide and want to discuss conformal abstention.");

        ConversationSummaryResponse resp = messagingService.startConversation(req);
        assertNotNull(resp);
        assertEquals(900L, resp.id());
        verify(conversationRepository, times(1)).save(any(Conversation.class));
        verify(conversationMessageRepository, times(1)).save(any(ConversationMessage.class));
    }

    @Test
    void facultyToLearnerAndAdminToFacultyBypassReadingGate() {
        // Case 1: Faculty messaging Learner (recipient is NOT faculty)
        when(userService.getCurrentUser()).thenReturn(faculty);
        when(userRepository.findById(learner.getId())).thenReturn(Optional.of(learner));
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> {
            Conversation c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 901L);
            return c;
        });
        when(conversationMessageRepository.save(any(ConversationMessage.class))).thenAnswer(inv -> inv.getArgument(0));

        NewConversationRequest facultyMsg = new NewConversationRequest();
        facultyMsg.setRecipientId(learner.getId());
        facultyMsg.setSubject("Interview invitation");
        facultyMsg.setBody("Please join our lab meeting this Friday.");
        assertNotNull(messagingService.startConversation(facultyMsg));

        // Case 2: Admin messaging Faculty (sender is ADMIN -> exempt)
        when(userService.getCurrentUser()).thenReturn(admin);
        when(userRepository.findById(faculty.getId())).thenReturn(Optional.of(faculty));

        NewConversationRequest adminMsg = new NewConversationRequest();
        adminMsg.setRecipientId(faculty.getId());
        adminMsg.setSubject("Platform announcement");
        adminMsg.setBody("Checking in on your department listings.");
        assertNotNull(messagingService.startConversation(adminMsg));

        verify(materialRepository, never())
                .findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(any());
    }

    @Test
    void funderAndUniversityRepBypassUndergraduateReadingGate() {
        User funder = makeUser(50L, "Dr. Arif Chowdhury", "funder@example.test", Set.of(Role.FUNDER));
        User rep = makeUser(51L, "Tanvir Ahmed", "rep@example.test", Set.of(Role.UNIVERSITY_REP));

        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(faculty))
                .thenReturn(List.of(paper1, labGuide));

        assertTrue(gateService.checkGate(funder, faculty).dmUnlocked());
        assertTrue(gateService.checkGate(rep, faculty).dmUnlocked());

        when(userRepository.findById(faculty.getId())).thenReturn(Optional.of(faculty));
        when(conversationRepository.save(any(Conversation.class))).thenAnswer(inv -> {
            Conversation c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 905L);
            return c;
        });
        when(conversationMessageRepository.save(any(ConversationMessage.class))).thenAnswer(inv -> inv.getArgument(0));

        when(userService.getCurrentUser()).thenReturn(funder);
        NewConversationRequest funderMsg = new NewConversationRequest();
        funderMsg.setRecipientId(faculty.getId());
        funderMsg.setSubject("Milestone grant due diligence");
        funderMsg.setBody("Hello Dr. Ahmed, discussing phase 2 instrumentation funding.");
        assertNotNull(messagingService.startConversation(funderMsg));

        when(userService.getCurrentUser()).thenReturn(rep);
        NewConversationRequest repMsg = new NewConversationRequest();
        repMsg.setRecipientId(faculty.getId());
        repMsg.setSubject("Graduate admissions coordination");
        repMsg.setBody("Confirming Fall 2027 fellowship nominations.");
        assertNotNull(messagingService.startConversation(repMsg));
    }

    @Test
    void facultySeederBucketsHydrologySeparatelyFromUrbanHeatWithZeroEmDashes() {
        FacultyDataSeeder seeder = new FacultyDataSeeder(
                materialRepository,
                userRepository,
                facultyProfileRepository,
                researchProjectRepository
        );

        User hydroFaculty = makeUser(88L, "Dr. Farhan Rahman", "farhan@example.test", Set.of(Role.FACULTY));
        FacultyProfile hydroProfile = new FacultyProfile();
        hydroProfile.setUser(hydroFaculty);
        hydroProfile.setExpertise("Hydrological Modeling & Flood Telemetry");
        hydroProfile.setDepartment("Civil & Water Engineering");

        when(materialRepository.count()).thenReturn(0L);
        when(userRepository.findActiveUsers()).thenReturn(List.of(hydroFaculty));
        when(facultyProfileRepository.findByUser(hydroFaculty)).thenReturn(Optional.of(hydroProfile));
        when(researchProjectRepository.findByCreatedBy(hydroFaculty)).thenReturn(List.of());

        seeder.run();

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<FacultyMaterial>> savedCaptor = ArgumentCaptor.forClass(List.class);
        verify(materialRepository, times(1)).saveAll(savedCaptor.capture());
        List<FacultyMaterial> seeded = savedCaptor.getValue();
        assertTrue(seeded.get(0).getTitle().toLowerCase().contains("river-stage"),
                "Hydrology faculty should receive river-stage paper, got: " + seeded.get(0).getTitle());
        assertTrue(seeded.stream().noneMatch(m ->
                (m.getSummary() != null && m.getSummary().contains("—"))
                        || (m.getContentText() != null && m.getContentText().contains("—"))));
    }

    // ─── AI Faculty Interview Simulator Tests ──────────────────────────────────

    @Test
    void interviewFlowWithLocalGroundedSimulatorStartReplyAndFinish() {
        when(userService.getCurrentUser()).thenReturn(learner);
        when(userRepository.findById(faculty.getId())).thenReturn(Optional.of(faculty));
        when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.of(facultyProfile));
        when(materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(faculty))
                .thenReturn(List.of(paper1, labGuide));
        when(researchProjectRepository.findByCreatedBy(faculty)).thenReturn(List.of(project1));
        when(geminiChatModel.isConfigured()).thenReturn(false);

        List<FacultyInterviewTurn> storedTurns = new ArrayList<>();
        AtomicLong turnIds = new AtomicLong(1);
        FacultyInterviewSession[] holder = new FacultyInterviewSession[1];

        when(sessionRepository.save(any(FacultyInterviewSession.class))).thenAnswer(inv -> {
            FacultyInterviewSession s = inv.getArgument(0);
            if (s.getId() == null) {
                ReflectionTestUtils.setField(s, "id", 300L);
            }
            holder[0] = s;
            return s;
        });
        when(sessionRepository.findById(300L)).thenAnswer(inv -> Optional.ofNullable(holder[0]));
        when(turnRepository.save(any(FacultyInterviewTurn.class))).thenAnswer(inv -> {
            FacultyInterviewTurn t = inv.getArgument(0);
            if (t.getId() == null) {
                ReflectionTestUtils.setField(t, "id", turnIds.getAndIncrement());
            }
            storedTurns.add(t);
            return t;
        });
        when(turnRepository.findBySessionOrderByTurnIndexAsc(any(FacultyInterviewSession.class)))
                .thenAnswer(inv -> new ArrayList<>(storedTurns));

        // 1. Start interview
        StartInterviewRequest startReq = new StartInterviewRequest();
        startReq.setTopicFocus("Calibrated Concept Bottlenecks");
        InterviewSessionResponse started = interviewService.startInterview(faculty.getId(), startReq);
        assertEquals(InterviewSessionStatus.ACTIVE, started.status());
        assertEquals("local-simulator", started.provider());
        assertEquals(1, started.turns().size());
        assertEquals(InterviewSpeaker.FACULTY_AI, started.turns().get(0).speaker());
        assertTrue(started.turns().get(0).message().contains("Calibrated Concept Bottlenecks"));

        // 2. Candidate reply 1
        InterviewReplyRequest reply1 = new InterviewReplyRequest();
        reply1.setMessage(
                "In Calibrated Concept Bottlenecks, concept leakage can allow spurious correlations to bypass "
                        + "the bottleneck under geographic distribution shift. I would run a deterministic baseline "
                        + "with leave-one-region-out validation splits and measure expected calibration error and "
                        + "subgroup recall alongside an ablation on Dirichlet uncertainty thresholds."
        );
        InterviewSessionResponse afterReply1 = interviewService.reply(300L, reply1);
        assertEquals(3, afterReply1.turns().size());
        assertEquals(InterviewSpeaker.CANDIDATE, afterReply1.turns().get(1).speaker());
        assertEquals(InterviewSpeaker.FACULTY_AI, afterReply1.turns().get(2).speaker());

        // 3. Candidate reply 2
        InterviewReplyRequest reply2 = new InterviewReplyRequest();
        reply2.setMessage(
                "Following your Applied Intelligence Lab reproducibility protocol, I would version the agronomy "
                        + "satellite dataset hashes, prevent plot-level leakage, and test conformal abstention on "
                        + "our climate-resilient agriculture baseline in PyTorch."
        );
        InterviewSessionResponse afterReply2 = interviewService.reply(300L, reply2);
        assertEquals(5, afterReply2.turns().size());

        // 4. Finish & evaluate scorecard
        InterviewSessionResponse finished = interviewService.finishInterview(300L);
        assertEquals(InterviewSessionStatus.COMPLETED, finished.status());
        assertNotNull(finished.overallScore());
        assertNotNull(finished.literatureScore());
        assertNotNull(finished.technicalScore());
        assertNotNull(finished.alignmentScore());
        assertTrue(finished.overallScore() >= 70, "Substantive grounded replies should earn a strong score");
        assertNotNull(finished.feedbackSummary());
        assertFalse(finished.feedbackSummary().isBlank());
        assertNotNull(finished.readinessBrief());
        assertTrue(finished.readinessBrief().contains(faculty.getFullName()));
        assertNotNull(finished.completedAt());

        // 5. Replying after completion is rejected
        ApiException completedEx = assertThrows(ApiException.class, () -> interviewService.reply(300L, reply1));
        assertEquals(HttpStatus.BAD_REQUEST, completedEx.getStatus());
    }

    @Test
    void interviewUsesGeminiWhenConfiguredAndFallsBackCleanlyOnLlmException() {
        when(userService.getCurrentUser()).thenReturn(learner);
        when(userRepository.findById(faculty.getId())).thenReturn(Optional.of(faculty));
        when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.of(facultyProfile));
        when(materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(faculty))
                .thenReturn(List.of(paper1));
        when(researchProjectRepository.findByCreatedBy(faculty)).thenReturn(List.of(project1));
        when(geminiChatModel.isConfigured()).thenReturn(true);

        List<FacultyInterviewTurn> storedTurns = new ArrayList<>();
        FacultyInterviewSession[] holder = new FacultyInterviewSession[1];

        when(sessionRepository.save(any(FacultyInterviewSession.class))).thenAnswer(inv -> {
            FacultyInterviewSession s = inv.getArgument(0);
            if (s.getId() == null) ReflectionTestUtils.setField(s, "id", 400L);
            holder[0] = s;
            return s;
        });
        when(sessionRepository.findById(400L)).thenAnswer(inv -> Optional.ofNullable(holder[0]));
        when(turnRepository.save(any(FacultyInterviewTurn.class))).thenAnswer(inv -> {
            FacultyInterviewTurn t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", (long) (storedTurns.size() + 1));
            storedTurns.add(t);
            return t;
        });
        when(turnRepository.findBySessionOrderByTurnIndexAsc(any(FacultyInterviewSession.class)))
                .thenAnswer(inv -> new ArrayList<>(storedTurns));

        // Gemini succeeds on start
        when(geminiChatModel.completeChat(anyString(), anyList()))
                .thenReturn("Welcome Maya. Looking closely at my CCBN paper, how would you detect concept leakage?")
                // Then fails on reply -> triggers clean local fallback!
                .thenThrow(new LlmException("Simulated timeout"));

        when(geminiChatModel.complete(anyString(), anyString()))
                .thenReturn("{\"overallScore\":86,\"literatureScore\":88,\"technicalScore\":85,\"alignmentScore\":84,"
                        + "\"feedbackSummary\":\"Strong engagement with concept leakage and calibration metrics.\","
                        + "\"readinessBrief\":\"Dear Dr. Sara Ahmed, I studied your CCBN paper and would love to discuss ablation experiments.\"}");

        InterviewSessionResponse started = interviewService.startInterview(faculty.getId(), new StartInterviewRequest());
        assertEquals("gemini", started.provider());
        assertTrue(started.turns().get(0).message().contains("concept leakage"));

        // Verify system prompt injected faculty materials & profile
        ArgumentCaptor<String> sysPromptCaptor = ArgumentCaptor.forClass(String.class);
        verify(geminiChatModel).completeChat(sysPromptCaptor.capture(), anyList());
        assertTrue(sysPromptCaptor.getValue().contains(paper1.getTitle()));
        assertTrue(sysPromptCaptor.getValue().contains(facultyProfile.getExpertise()));

        // Reply triggers LlmException -> falls back without crashing
        InterviewReplyRequest replyReq = new InterviewReplyRequest();
        replyReq.setMessage("I would evaluate concept leakage using conditional mutual information and calibration curves.");
        InterviewSessionResponse replied = interviewService.reply(400L, replyReq);
        assertEquals("local-simulator", replied.provider());
        assertEquals(3, replied.turns().size());

        // Finish parses Gemini JSON scorecard
        InterviewSessionResponse finished = interviewService.finishInterview(400L);
        assertEquals("gemini", finished.provider());
        assertEquals(86, finished.overallScore());
        assertEquals(88, finished.literatureScore());
        assertEquals(85, finished.technicalScore());
        assertEquals(84, finished.alignmentScore());
        assertTrue(finished.readinessBrief().contains("CCBN paper"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void interviewEnforcesOwnerAndSendsAlternatingUserModelTurnsToGemini() {
        User otherLearner = makeUser(22L, "Other Student", "other@example.test", Set.of(Role.LEARNER));
        FacultyInterviewSession session = new FacultyInterviewSession();
        ReflectionTestUtils.setField(session, "id", 410L);
        session.setCandidate(learner);
        session.setFaculty(faculty);
        session.setStatus(InterviewSessionStatus.ACTIVE);
        session.setProvider("gemini");

        FacultyInterviewTurn turn0 = new FacultyInterviewTurn();
        ReflectionTestUtils.setField(turn0, "id", 1L);
        turn0.setSession(session);
        turn0.setTurnIndex(0);
        turn0.setSpeaker(InterviewSpeaker.FACULTY_AI);
        turn0.setMessage("Opening professor question.");

        when(sessionRepository.findById(410L)).thenReturn(Optional.of(session));

        // Different candidate gets 403
        when(userService.getCurrentUser()).thenReturn(otherLearner);
        InterviewReplyRequest replyReq = new InterviewReplyRequest();
        replyReq.setMessage("Trying to hijack session.");
        ApiException forbidden = assertThrows(ApiException.class, () -> interviewService.reply(410L, replyReq));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatus());

        // Owner sends reply -> verify Gemini receives [user, model, user]
        when(userService.getCurrentUser()).thenReturn(learner);
        when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.of(facultyProfile));
        when(materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(faculty)).thenReturn(List.of(paper1));
        when(researchProjectRepository.findByCreatedBy(faculty)).thenReturn(List.of(project1));
        when(turnRepository.findBySessionOrderByTurnIndexAsc(session)).thenReturn(List.of(turn0));
        when(turnRepository.save(any(FacultyInterviewTurn.class))).thenAnswer(inv -> inv.getArgument(0));
        when(geminiChatModel.isConfigured()).thenReturn(true);
        when(geminiChatModel.completeChat(anyString(), anyList())).thenReturn("Follow-up question from Gemini.");

        interviewService.reply(410L, replyReq);

        ArgumentCaptor<List<GeminiChatModel.ChatTurn>> turnsCaptor = ArgumentCaptor.forClass(List.class);
        verify(geminiChatModel).completeChat(anyString(), turnsCaptor.capture());
        List<GeminiChatModel.ChatTurn> sent = turnsCaptor.getValue();
        assertEquals(3, sent.size());
        assertEquals("user", sent.get(0).role());
        assertEquals("model", sent.get(1).role());
        assertEquals("user", sent.get(2).role());
    }

    @Test
    void seederIsIdempotentAndSeedsDomainMaterialsForFacultyUsers() {
        FacultyDataSeeder seeder = new FacultyDataSeeder(
                materialRepository,
                userRepository,
                facultyProfileRepository,
                researchProjectRepository
        );

        // Already seeded -> no-op
        when(materialRepository.count()).thenReturn(3L);
        seeder.run();
        verify(materialRepository, never()).saveAll(anyList());

        // Empty -> seeds 3 works for AI/ML faculty
        when(materialRepository.count()).thenReturn(0L);
        when(userRepository.findActiveUsers()).thenReturn(List.of(learner, faculty));
        when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.of(facultyProfile));
        when(researchProjectRepository.findByCreatedBy(faculty)).thenReturn(List.of(project1));

        seeder.run();

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<FacultyMaterial>> savedCaptor = ArgumentCaptor.forClass(List.class);
        verify(materialRepository, times(1)).saveAll(savedCaptor.capture());
        List<FacultyMaterial> seeded = savedCaptor.getValue();
        assertTrue(seeded.size() >= 2);
        assertTrue(seeded.stream().anyMatch(FacultyMaterial::isRequiredForContact));
        assertTrue(seeded.stream().allMatch(m -> m.getContentText() != null && m.getContentText().length() > 300));
    }

    // ─── Helpers ───────────────────────────────────────────────────────────────

    private User makeUser(Long id, String fullName, String email, Set<Role> roles) {
        User u = new User();
        ReflectionTestUtils.setField(u, "id", id);
        u.setFullName(fullName);
        u.setEmail(email);
        u.setRoles(roles);
        u.setEnabled(true);
        u.setSuspended(false);
        return u;
    }

    private FacultyMaterial makeMaterial(Long id,
                                         User owner,
                                         String title,
                                         FacultyMaterialType type,
                                         boolean required,
                                         String summary,
                                         String takeaways,
                                         String content) {
        FacultyMaterial m = new FacultyMaterial();
        ReflectionTestUtils.setField(m, "id", id);
        m.setFaculty(owner);
        m.setTitle(title);
        m.setMaterialType(type);
        m.setRequiredForContact(required);
        m.setSummary(summary);
        m.setKeyTakeaways(takeaways);
        m.setContentText(content);
        m.setEstimatedReadMinutes(7);
        return m;
    }

    private FacultyMaterialRead makeRead(FacultyMaterial material, User reader, String note) {
        FacultyMaterialRead r = new FacultyMaterialRead();
        r.setMaterial(material);
        r.setReader(reader);
        r.setReflectionNote(note);
        r.setReadAt(Instant.now());
        return r;
    }
}

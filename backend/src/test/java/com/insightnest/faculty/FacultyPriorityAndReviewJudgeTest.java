package com.insightnest.faculty;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.LlmException;
import com.insightnest.config.StorageProperties;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.FacultyHubResponse;
import com.insightnest.faculty.dto.FacultyInboxPriorityDto;
import com.insightnest.faculty.dto.FacultyMaterialResponse;
import com.insightnest.faculty.dto.PaperReviewVerdictDto;
import com.insightnest.faculty.dto.VerifyPaperReviewRequest;
import com.insightnest.messaging.Conversation;
import com.insightnest.messaging.ConversationMessage;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.messaging.MessagingService;
import com.insightnest.messaging.dto.ConversationSummaryResponse;
import com.insightnest.messaging.dto.ConversationThreadResponse;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.research.ResearchJoinRequest;
import com.insightnest.research.ResearchJoinRequestRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.research.ResearchService;
import com.insightnest.research.dto.ResearchJoinRequestResponse;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.ByteArrayOutputStream;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FacultyPriorityAndReviewJudgeTest {

    @TempDir
    Path tempDir;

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
    private LearnerProfileRepository learnerProfileRepository;
    @Mock
    private UserProfileRepository userProfileRepository;
    @Mock
    private ResearchProjectRepository researchProjectRepository;
    @Mock
    private ResearchJoinRequestRepository joinRequestRepository;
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

    private StorageProperties storageProperties;
    private FacultyGateService gateService;
    private FacultyMaterialService materialService;
    private PaperReviewJudgeService judgeService;
    private MessagingService messagingService;
    private ResearchService researchService;

    private User nusratLearner;
    private User arifLearner;
    private User profFarhan;
    private User profLukas;
    private User adminUser;
    private FacultyMaterial farhanPaper;
    private FacultyMaterial lukasPaper;
    private ResearchProject farhanProject;

    @BeforeEach
    void setUp() {
        storageProperties = new StorageProperties();
        storageProperties.setPath(tempDir.toString());

        gateService = new FacultyGateService(
                materialRepository,
                readRepository,
                userRepository,
                userService,
                eventPublisher,
                sessionRepository,
                turnRepository,
                facultyProfileRepository,
                learnerProfileRepository,
                userProfileRepository,
                researchProjectRepository
        );
        materialService = new FacultyMaterialService(
                materialRepository,
                readRepository,
                gateService,
                userRepository,
                userService,
                facultyProfileRepository,
                researchProjectRepository,
                storageProperties,
                geminiChatModel,
                eventPublisher,
                userProfileRepository
        );
        judgeService = new PaperReviewJudgeService(
                materialRepository,
                readRepository,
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
        researchService = new ResearchService(
                researchProjectRepository,
                joinRequestRepository,
                userService,
                eventPublisher,
                gateService
        );

        nusratLearner = makeUser(11L, "Nusrat Jahan", "nusrat.jahan@insightnest.com", Set.of(Role.LEARNER));
        arifLearner = makeUser(12L, "Arif Hossain", "arif.hossain@du.ac.bd", Set.of(Role.LEARNER));
        profFarhan = makeUser(21L, "Prof. Dr. Farhan Rahman", "farhan.rahman@insightnest.com", Set.of(Role.FACULTY));
        profLukas = makeUser(22L, "Prof. Dr. Lukas Meier", "lukas.meier@ethz.ch", Set.of(Role.FACULTY));
        adminUser = makeUser(1L, "Dr. Kamal Uddin", "admin@insightnest.com", Set.of(Role.ADMIN));

        farhanPaper = new FacultyMaterial();
        ReflectionTestUtils.setField(farhanPaper, "id", 201L);
        farhanPaper.setFaculty(profFarhan);
        farhanPaper.setTitle("Physics-Guided Ensemble River-Stage Forecasting with Low-Cost Ultrasonic Telemetry");
        farhanPaper.setMaterialType(FacultyMaterialType.PAPER);
        farhanPaper.setPublicationYear(2025);
        farhanPaper.setVenue("Water Resources Research");
        farhanPaper.setDoi("10.1029/2025WR038412");
        farhanPaper.setExternalUrl("https://doi.org/10.1029/2025WR038412");
        farhanPaper.setSummary("Combines solar-powered LoRaWAN ultrasonic river gauges with Muskingum-Cunge routing and quantile gradient boosting to extend 72-hour monsoon flood warning lead times across data-sparse delta basins.");
        farhanPaper.setKeyTakeaways("• Coupling physical channel routing with quantile trees cuts 48-hour river-stage MAE from 29.0 cm to 13.4 cm.\n"
                + "• Rolling monsoon-year forward splits prevent seasonal leakage.");
        farhanPaper.setContentText("1. Introduction\nRiverine floods outpace manual staff-gauge reporting across delta basins.\n\n"
                + "2. Methodology\nWe embed a differentiable Muskingum-Cunge hydrodynamic routing backbone with quantile gradient-boosted trees calibrated via Continuous Ranked Probability Score (CRPS).\n\n"
                + "3.1 Validation Splits\nRolling flood-year forward-chaining holdouts prevent temporal storm leakage.\n\n"
                + "4. Results\nTelemetry uptime reached 98.4% while cutting 48-hour MAE by 53%.\n\n"
                + "5. Limitations\nBank erosion around bridge-pier mounts and SAR cloud-cover assimilation remain open bottlenecks.");
        farhanPaper.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(List.of(
                "1. Introduction",
                "2. Methodology",
                "3.1 Validation Splits",
                "4. Results",
                "5. Limitations"
        )));
        farhanPaper.setRequiredForContact(true);

        lukasPaper = new FacultyMaterial();
        ReflectionTestUtils.setField(lukasPaper, "id", 301L);
        lukasPaper.setFaculty(profLukas);
        lukasPaper.setTitle("Certifiably Safe Visual-Inertial Navigation Under Severe Illumination Shift");
        lukasPaper.setMaterialType(FacultyMaterialType.PAPER);
        lukasPaper.setDoi("10.1109/TRO.2025.3418920");
        lukasPaper.setSummary("Couples event-camera visual-inertial odometry with control barrier functions for subterranean robots.");
        lukasPaper.setContentText("1. Introduction\nSubterranean VIO drift.\n\n2. Methodology\nQuadratic-program CBF safety filter.\n\n3. Limitations\nLED flicker saturation.");
        lukasPaper.setRequiredForContact(true);

        farhanProject = new ResearchProject();
        ReflectionTestUtils.setField(farhanProject, "id", 701L);
        farhanProject.setCreatedBy(profFarhan);
        farhanProject.setTitle("Physics-Guided Monsoon Flood Forecasting & LoRaWAN River Telemetry");
        farhanProject.setRequiredSkills("Python, PyTorch, Hydrological ML, LoRaWAN Telemetry, Calibration");
        farhanProject.setTags("Hydrology, Flood Forecasting, Quantile Boosting");
        farhanProject.setStatus(ResearchProjectStatus.OPEN);
    }

    @Test
    void pdfUploadExtractsPrivateTextAndSectionsWhileEnforcingStudentCopyrightGuardAndRedaction() throws Exception {
        byte[] pdfBytes = buildSampleAcademicPdf();
        MockMultipartFile pdfFile = new MockMultipartFile(
                "file",
                "river-stage-forecasting.pdf",
                "application/pdf",
                pdfBytes
        );

        when(userService.getCurrentUser()).thenReturn(profFarhan);
        when(materialRepository.countByFaculty(profFarhan)).thenReturn(0L);
        FacultyMaterial[] savedHolder = new FacultyMaterial[1];
        when(materialRepository.save(any(FacultyMaterial.class))).thenAnswer(inv -> {
            FacultyMaterial m = inv.getArgument(0);
            ReflectionTestUtils.setField(m, "id", 555L);
            savedHolder[0] = m;
            return m;
        });

        FacultyMaterialResponse uploaded = materialService.uploadMaterial(
                "River-Stage Telemetry Paper",
                FacultyMaterialType.PAPER,
                2025,
                "Water Resources Research",
                "Public abstract summarizing river-stage forecasting.",
                null,
                null,
                null,
                "https://doi.org/10.1029/2025WR038412",
                null,
                true,
                8,
                pdfFile
        );

        assertEquals("10.1029/2025WR038412", uploaded.doi());
        assertEquals("https://doi.org/10.1029/2025WR038412", uploaded.externalUrl());
        assertTrue(uploaded.hasUploadedFile());
        assertTrue(uploaded.contentText().contains("Muskingum-Cunge"));
        assertTrue(uploaded.sectionOutline().stream().anyMatch(s -> s.contains("Methodology")));
        assertTrue(uploaded.sectionOutline().stream().anyMatch(s -> s.contains("Limitations")));

        when(materialRepository.findById(555L)).thenReturn(Optional.of(savedHolder[0]));

        // Student attempting to download PDF receives 403 FORBIDDEN
        when(userService.getCurrentUser()).thenReturn(nusratLearner);
        ApiException learnerDenied = assertThrows(ApiException.class,
                () -> materialService.getDownloadableMaterial(555L));
        assertEquals(HttpStatus.FORBIDDEN, learnerDenied.getStatus());
        assertTrue(learnerDenied.getMessage().contains("official DOI link"));

        // Different professor attempting to download Prof Farhan's private PDF also receives 403 FORBIDDEN
        when(userService.getCurrentUser()).thenReturn(profLukas);
        ApiException otherProfDenied = assertThrows(ApiException.class,
                () -> materialService.getDownloadableMaterial(555L));
        assertEquals(HttpStatus.FORBIDDEN, otherProfDenied.getStatus());

        // Owning professor and ADMIN are allowed to access their stored PDF
        when(userService.getCurrentUser()).thenReturn(profFarhan);
        assertNotNull(materialService.getDownloadableMaterial(555L));
        when(userService.getCurrentUser()).thenReturn(adminUser);
        assertNotNull(materialService.getDownloadableMaterial(555L));

        // getFacultyHub redacts contentText to "" for Learner, while preserving it for owning Faculty
        when(userRepository.findById(profFarhan.getId())).thenReturn(Optional.of(profFarhan));
        when(facultyProfileRepository.findByUser(profFarhan)).thenReturn(Optional.empty());
        when(researchProjectRepository.findByCreatedBy(profFarhan)).thenReturn(List.of(farhanProject));
        when(materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(savedHolder[0]));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(savedHolder[0]));
        when(geminiChatModel.isConfigured()).thenReturn(false);

        when(userService.findCurrentUser()).thenReturn(Optional.of(nusratLearner));
        when(readRepository.findByReaderAndMaterialFaculty(nusratLearner, profFarhan)).thenReturn(List.of());
        FacultyHubResponse learnerHub = materialService.getFacultyHub(profFarhan.getId());
        assertEquals("", learnerHub.materials().get(0).contentText(),
                "Private PDF contentText must be redacted for non-owner viewers");
        assertEquals("10.1029/2025WR038412", learnerHub.materials().get(0).doi());
        assertFalse(learnerHub.materials().get(0).sectionOutline().isEmpty());

        when(userService.findCurrentUser()).thenReturn(Optional.of(profFarhan));
        when(readRepository.findByReaderAndMaterialFaculty(profFarhan, profFarhan)).thenReturn(List.of());
        FacultyHubResponse ownerHub = materialService.getFacultyHub(profFarhan.getId());
        assertTrue(ownerHub.materials().get(0).contentText().contains("Muskingum-Cunge"),
                "Owning professor must retain visibility into private contentText");
    }

    @Test
    void reviewJudgeRejectsAbstractCopyPasteAndVerifiesSubstantiveMethodologyReview() {
        when(userService.getCurrentUser()).thenReturn(nusratLearner);
        when(materialRepository.findById(farhanPaper.getId())).thenReturn(Optional.of(farhanPaper));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(farhanPaper));
        when(geminiChatModel.isConfigured()).thenReturn(false);

        List<FacultyMaterialRead> storedReads = new ArrayList<>();
        when(readRepository.findByReaderAndMaterialFaculty(nusratLearner, profFarhan)).thenAnswer(inv -> storedReads);

        // 1. Verbatim / near-verbatim copy-paste of the public abstract is rejected
        VerifyPaperReviewRequest copyReq = new VerifyPaperReviewRequest(
                farhanPaper.getSummary() + " This paper is very interesting for flood warning across delta basins."
        );
        PaperReviewVerdictDto copyVerdict = judgeService.verifyReview(farhanPaper.getId(), copyReq);
        assertFalse(copyVerdict.verified());
        assertTrue(copyVerdict.abstractCopyPasteDetected());
        assertTrue(copyVerdict.feedback().contains("2. Methodology"));
        assertFalse(copyVerdict.gateStatus().dmUnlocked());
        verify(readRepository, never()).save(any());

        // 2. Too-short superficial comment (< 22 words) is rejected
        VerifyPaperReviewRequest shortReq = new VerifyPaperReviewRequest("Great paper on flood forecasting and sensors.");
        PaperReviewVerdictDto shortVerdict = judgeService.verifyReview(farhanPaper.getId(), shortReq);
        assertFalse(shortVerdict.verified());
        assertTrue(shortVerdict.abstractCopyPasteDetected());
        verify(readRepository, never()).save(any());

        // 3. Substantive analytical review covering methodology, splits, metrics & limitations is verified!
        when(readRepository.findByMaterialAndReader(farhanPaper, nusratLearner)).thenReturn(Optional.empty());
        when(readRepository.save(any(FacultyMaterialRead.class))).thenAnswer(inv -> {
            FacultyMaterialRead r = inv.getArgument(0);
            storedReads.add(r);
            return r;
        });

        VerifyPaperReviewRequest genuineReq = new VerifyPaperReviewRequest(
                "In Section 2, embedding a differentiable Muskingum-Cunge hydrodynamic routing backbone with CRPS-calibrated "
                        + "quantile gradient-boosted trees prevents rating-curve extrapolation failure during monsoon scour. "
                        + "Enforcing rolling flood-year forward-chaining validation splits eliminates storm leakage and cuts 48-hour MAE "
                        + "by 53% at 98.4% uptime, though bridge-pier bank erosion and SAR cloud-cover assimilation remain key limitations."
        );
        PaperReviewVerdictDto genuineVerdict = judgeService.verifyReview(farhanPaper.getId(), genuineReq);
        assertTrue(genuineVerdict.verified());
        assertFalse(genuineVerdict.abstractCopyPasteDetected());
        assertTrue(genuineVerdict.comprehensionScore() >= 75,
                "Expected high comprehension score, got " + genuineVerdict.comprehensionScore());
        assertFalse(genuineVerdict.matchedSections().isEmpty());
        assertTrue(genuineVerdict.gateStatus().dmUnlocked());
        assertEquals(1, storedReads.size());
        assertTrue(storedReads.get(0).isReviewVerified());

        // 4. Gemini LlmException falls back cleanly to deterministic rubric
        when(geminiChatModel.isConfigured()).thenReturn(true);
        when(geminiChatModel.complete(anyString(), anyString())).thenThrow(new LlmException("Quota exceeded"));
        PaperReviewVerdictDto fallbackVerdict = judgeService.verifyReview(farhanPaper.getId(), genuineReq);
        assertTrue(fallbackVerdict.verified());
        assertEquals(PaperReviewJudgeService.PROVIDER_LOCAL_JUDGE, fallbackVerdict.providerUsed());
    }

    @Test
    void priorityTagRequiresBothReadingsAndVivaEnforcesStrictFacultyPrivacyAndSortsTopOfInbox() {
        FacultyProfile fp = new FacultyProfile();
        fp.setUser(profFarhan);
        fp.setExpertise("Hydrological ML, LoRaWAN Telemetry, Calibration");
        fp.setResearchInterests("Muskingum-Cunge routing, quantile boosting, PyTorch");

        LearnerProfile nusratLp = new LearnerProfile();
        nusratLp.setUser(nusratLearner);
        nusratLp.setProjects("Quantile Flood Forecaster in Python & PyTorch; LoRaWAN Telemetry Filter");

        UserProfile farhanUp = new UserProfile();
        farhanUp.setUser(profFarhan);
        farhanUp.setIntakeNote("Accepting PhD scholars in hydrological ML and PyTorch");

        lenient().when(facultyProfileRepository.findByUser(profFarhan)).thenReturn(Optional.of(fp));
        lenient().when(learnerProfileRepository.findByUser(nusratLearner)).thenReturn(Optional.of(nusratLp));
        lenient().when(userProfileRepository.findByUser(profFarhan)).thenReturn(Optional.of(farhanUp));
        lenient().when(researchProjectRepository.findByCreatedBy(profFarhan)).thenReturn(List.of(farhanProject));

        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(farhanPaper));
        lenient().when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profLukas))
                .thenReturn(List.of(lukasPaper));

        FacultyMaterialRead nusratVerifiedRead = new FacultyMaterialRead();
        nusratVerifiedRead.setMaterial(farhanPaper);
        nusratVerifiedRead.setReader(nusratLearner);
        nusratVerifiedRead.setComprehensionScore(91);
        nusratVerifiedRead.setReviewVerified(true);
        nusratVerifiedRead.setReflectionNote("Analyzed Muskingum-Cunge routing, CRPS calibration, and bank-erosion limitations.");

        FacultyMaterialRead arifVerifiedRead = new FacultyMaterialRead();
        arifVerifiedRead.setMaterial(farhanPaper);
        arifVerifiedRead.setReader(arifLearner);
        arifVerifiedRead.setComprehensionScore(82);
        arifVerifiedRead.setReviewVerified(true);
        arifVerifiedRead.setReflectionNote("Reviewed LoRaWAN telemetry calibration and forward splits.");

        FacultyInterviewSession completedViva = new FacultyInterviewSession();
        ReflectionTestUtils.setField(completedViva, "id", 801L);
        completedViva.setCandidate(nusratLearner);
        completedViva.setFaculty(profFarhan);
        completedViva.setStatus(InterviewSessionStatus.COMPLETED);
        completedViva.setOverallScore(89);
        completedViva.setLiteratureScore(92);
        completedViva.setTechnicalScore(88);
        completedViva.setAlignmentScore(87);
        completedViva.setCompletedAt(Instant.now().minus(30, ChronoUnit.MINUTES));

        // Case 1: Reading-only (Arif has verified paper review, NO Viva) -> NO priority tag!
        when(readRepository.findByReaderAndMaterialFaculty(arifLearner, profFarhan)).thenReturn(List.of(arifVerifiedRead));
        when(sessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(arifLearner, profFarhan)).thenReturn(List.of());
        FacultyInboxPriorityDto readingOnly = gateService.buildFacultyInboxPriority(arifLearner, profFarhan, profFarhan, null);
        assertNotNull(readingOnly);
        assertFalse(readingOnly.priorityQualified());
        assertNull(readingOnly.badgeLabel());
        assertEquals(0, readingOnly.priorityScore());

        // Case 2: Viva-only (Viva completed, 0 verified required readings) -> NO priority tag!
        when(readRepository.findByReaderAndMaterialFaculty(nusratLearner, profFarhan)).thenReturn(List.of());
        when(sessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(nusratLearner, profFarhan))
                .thenReturn(List.of(completedViva));
        FacultyInboxPriorityDto vivaOnly = gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, profFarhan, 801L);
        assertNotNull(vivaOnly);
        assertFalse(vivaOnly.priorityQualified());
        assertNull(vivaOnly.badgeLabel());
        assertEquals(0, vivaOnly.priorityScore());

        // Case 3: BOTH completed for Prof Farhan -> priority tag visible ONLY to Prof Farhan!
        when(readRepository.findByReaderAndMaterialFaculty(nusratLearner, profFarhan)).thenReturn(List.of(nusratVerifiedRead));
        lenient().when(sessionRepository.findById(801L)).thenReturn(Optional.of(completedViva));
        lenient().when(turnRepository.findBySessionOrderByTurnIndexAsc(completedViva)).thenReturn(List.of());

        FacultyInboxPriorityDto forProfFarhan = gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, profFarhan, 801L);
        assertNotNull(forProfFarhan);
        assertTrue(forProfFarhan.priorityQualified());
        assertEquals("Priority · Verified Reviews + Viva (89/100)", forProfFarhan.badgeLabel());
        assertTrue(forProfFarhan.priorityScore() >= 85);
        assertFalse(forProfFarhan.matchedFacultyNeeds().isEmpty());

        // STRICT PRIVACY: null for Learner, null for Prof Lukas, null for Admin!
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, nusratLearner, 801L));
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, profLukas, 801L));
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, adminUser, 801L));

        // Cross-faculty scoping: in Prof Lukas's own inbox, Nusrat has NOT done Prof Lukas's viva -> NOT priority!
        FacultyMaterialRead lukasRead = new FacultyMaterialRead();
        lukasRead.setMaterial(lukasPaper);
        lukasRead.setReader(nusratLearner);
        lukasRead.setReviewVerified(true);
        when(readRepository.findByReaderAndMaterialFaculty(nusratLearner, profLukas)).thenReturn(List.of(lukasRead));
        when(sessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(nusratLearner, profLukas)).thenReturn(List.of());
        FacultyInboxPriorityDto inLukasInbox = gateService.buildFacultyInboxPriority(nusratLearner, profLukas, profLukas, null);
        assertNotNull(inLukasInbox);
        assertFalse(inLukasInbox.priorityQualified());
        assertNull(inLukasInbox.badgeLabel());

        // Case 4: Inbox Sorting & Filtering in MessagingService
        // Arif's regular message is NEWER (5 mins ago) than Nusrat's priority message (25 mins ago),
        // yet Nusrat MUST sort #1 in Prof Farhan's inbox!
        Instant now = Instant.now();
        Conversation convArif = new Conversation();
        ReflectionTestUtils.setField(convArif, "id", 901L);
        convArif.setInitiator(arifLearner);
        convArif.setRecipient(profFarhan);
        convArif.setSubject("Regular inquiry");
        convArif.setLastMessageAt(now.minus(5, ChronoUnit.MINUTES));

        Conversation convNusrat = new Conversation();
        ReflectionTestUtils.setField(convNusrat, "id", 902L);
        convNusrat.setInitiator(nusratLearner);
        convNusrat.setRecipient(profFarhan);
        convNusrat.setSubject("Priority inquiry");
        convNusrat.setInterviewSessionId(801L);
        convNusrat.setLastMessageAt(now.minus(25, ChronoUnit.MINUTES));

        when(conversationRepository.findAllByParticipant(profFarhan)).thenReturn(List.of(convArif, convNusrat));
        when(conversationMessageRepository.countUnreadForUser(any(), eq(profFarhan))).thenReturn(1L);
        when(conversationMessageRepository.findLastMessage(any(), any())).thenReturn(List.of());

        when(userService.getCurrentUser()).thenReturn(profFarhan);
        Page<ConversationSummaryResponse> allPage = messagingService.listMyConversations(PageRequest.of(0, 20), "ALL");
        assertEquals(2, allPage.getTotalElements());
        assertEquals(902L, allPage.getContent().get(0).id(), "Priority candidate Nusrat must be pinned #1");
        assertTrue(allPage.getContent().get(0).facultyPriority().priorityQualified());
        assertEquals(901L, allPage.getContent().get(1).id());
        assertFalse(allPage.getContent().get(1).facultyPriority().priorityQualified());

        Page<ConversationSummaryResponse> priorityOnlyPage = messagingService.listMyConversations(PageRequest.of(0, 20), "PRIORITY");
        assertEquals(1, priorityOnlyPage.getTotalElements());
        assertEquals(902L, priorityOnlyPage.getContent().get(0).id());

        // Thread view: Prof Farhan sees readiness + priority; Learner sees BOTH as null!
        when(conversationRepository.findById(902L)).thenReturn(Optional.of(convNusrat));
        when(conversationMessageRepository.findByConversationOrderBySentAtAsc(convNusrat)).thenReturn(List.of(new ConversationMessage()));

        ConversationThreadResponse profThread = messagingService.getThread(902L);
        assertNotNull(profThread.candidateReadiness());
        assertNotNull(profThread.facultyPriority());
        assertTrue(profThread.facultyPriority().priorityQualified());

        when(userService.getCurrentUser()).thenReturn(nusratLearner);
        ConversationThreadResponse learnerThread = messagingService.getThread(902L);
        assertNull(learnerThread.candidateReadiness(), "Learner must never see candidateReadiness in getThread");
        assertNull(learnerThread.facultyPriority(), "Learner must never see facultyPriority in getThread");

        // Case 5: ResearchService.getOwnedRequests() sorts Nusrat #1 & hides priority from Learner
        ResearchJoinRequest reqArif = new ResearchJoinRequest();
        ReflectionTestUtils.setField(reqArif, "id", 601L);
        reqArif.setProject(farhanProject);
        reqArif.setRequester(arifLearner);

        ResearchJoinRequest reqNusrat = new ResearchJoinRequest();
        ReflectionTestUtils.setField(reqNusrat, "id", 602L);
        reqNusrat.setProject(farhanProject);
        reqNusrat.setRequester(nusratLearner);
        reqNusrat.setInterviewSessionId(801L);

        when(joinRequestRepository.findByProjectCreatedBy(profFarhan)).thenReturn(List.of(reqArif, reqNusrat));

        when(userService.getCurrentUser()).thenReturn(profFarhan);
        when(userService.findCurrentUser()).thenReturn(Optional.of(profFarhan));
        List<ResearchJoinRequest> sortedOwned = researchService.getOwnedRequests();
        assertEquals(602L, sortedOwned.get(0).getId(), "Priority candidate join request must sort #1");
        ResearchJoinRequestResponse ownerJoinView = researchService.toJoinResponse(sortedOwned.get(0));
        assertNotNull(ownerJoinView.facultyPriority());
        assertTrue(ownerJoinView.facultyPriority().priorityQualified());

        when(userService.findCurrentUser()).thenReturn(Optional.of(nusratLearner));
        ResearchJoinRequestResponse learnerJoinView = researchService.toJoinResponse(reqNusrat);
        assertNull(learnerJoinView.facultyPriority(), "Learner must never receive facultyPriority on join request");
    }

    private byte[] buildSampleAcademicPdf() throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.beginText();
                cs.setFont(font, 11);
                cs.setLeading(15f);
                cs.newLineAtOffset(50, 740);
                String[] lines = {
                        "1. Introduction",
                        "Deltaic river floods require low-latency ultrasonic stage telemetry.",
                        "2. Methodology",
                        "Differentiable Muskingum-Cunge channel routing coupled with CRPS quantile trees.",
                        "3.1 Validation Splits",
                        "Rolling monsoon-year forward-chaining holdout splits avoid temporal leakage.",
                        "4. Results",
                        "Cuts 48-hour stage MAE from 29.0 cm to 13.4 cm across tributary nodes.",
                        "5. Limitations",
                        "Bridge-pier bank erosion and monsoon cloud occlusion require SAR fusion."
                };
                for (String line : lines) {
                    cs.showText(line);
                    cs.newLine();
                }
                cs.endText();
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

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
}

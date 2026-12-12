package com.insightnest.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.auth.AuthService;
import com.insightnest.auth.dto.AuthResponse;
import com.insightnest.auth.dto.LoginRequest;
import com.insightnest.auth.dto.PersonaLoginRequest;
import com.insightnest.auth.dto.RegisterRequest;
import com.insightnest.auth.dto.ShowcasePersonaDto;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.config.JwtService;
import com.insightnest.config.StorageProperties;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.FacultyGateService;
import com.insightnest.faculty.FacultyInterviewSession;
import com.insightnest.faculty.FacultyInterviewSessionRepository;
import com.insightnest.faculty.FacultyInterviewTurnRepository;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialOutlineUtil;
import com.insightnest.faculty.FacultyMaterialRead;
import com.insightnest.faculty.FacultyMaterialReadRepository;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.faculty.FacultyMaterialService;
import com.insightnest.faculty.FacultyMaterialType;
import com.insightnest.faculty.InterviewSessionStatus;
import com.insightnest.faculty.PaperReviewJudgeService;
import com.insightnest.faculty.dto.FacultyHubResponse;
import com.insightnest.faculty.dto.FacultyInboxPriorityDto;
import com.insightnest.faculty.dto.FacultyMaterialResponse;
import com.insightnest.faculty.dto.PaperReviewVerdictDto;
import com.insightnest.faculty.dto.UpdateFacultyMaterialRequest;
import com.insightnest.faculty.dto.VerifyPaperReviewRequest;
import com.insightnest.messaging.Conversation;
import com.insightnest.messaging.ConversationMessage;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.messaging.MessagingService;
import com.insightnest.messaging.dto.ConversationSummaryResponse;
import com.insightnest.messaging.dto.ConversationThreadResponse;
import com.insightnest.messaging.dto.NewConversationRequest;
import com.insightnest.messaging.dto.ReplyRequest;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.research.ResearchJoinRequest;
import com.insightnest.research.ResearchJoinRequestRepository;
import com.insightnest.research.ResearchJoinStatus;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.research.ResearchService;
import com.insightnest.research.dto.ResearchJoinRequestResponse;
import com.insightnest.research.dto.ResearchJoinStatusRequest;
import com.insightnest.research.dto.ResearchProjectRequest;
import com.insightnest.research.dto.ResearchProjectStatusRequest;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.RefreshToken;
import com.insightnest.user.RefreshTokenRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserCleanupService;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import com.insightnest.user.dto.PublicUserResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * Comprehensive Track 4 security assurance suite verifying entity serialization hygiene,
 * faculty inbox priority privacy, private copyright PDF/full-text redaction, anti-copy-paste
 * review verification, IDOR guards across messaging and research, and spared showcase login.
 */
@ExtendWith(MockitoExtension.class)
class SecurityAssuranceAuditTest {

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
    private ConversationRepository conversationRepository;
    @Mock
    private ConversationMessageRepository conversationMessageRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private UserService userService;
    @Mock
    private GeminiChatModel geminiChatModel;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private JwtService jwtService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private ObjectMapper objectMapper;
    private FacultyGateService gateService;
    private FacultyMaterialService materialService;
    private PaperReviewJudgeService judgeService;
    private MessagingService messagingService;
    private ResearchService researchService;
    private AuthService authService;

    private User nusratLearner;
    private User arifLearner;
    private User profFarhan;
    private User profLukas;
    private User repTanvir;
    private User funderTariq;
    private User adminKamal;

    private FacultyMaterial farhanPaper;
    private ResearchProject farhanProject;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();

        StorageProperties storageProperties = new StorageProperties();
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
                objectMapper,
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
        authService = new AuthService(
                userRepository,
                refreshTokenRepository,
                learnerProfileRepository,
                facultyProfileRepository,
                passwordEncoder,
                authenticationManager,
                jwtService,
                eventPublisher
        );

        nusratLearner = makeUser(11L, "Nusrat Jahan", "nusrat.jahan@insightnest.com", Set.of(Role.LEARNER));
        arifLearner = makeUser(12L, "Arif Hossain", "arif.hossain@du.ac.bd", Set.of(Role.LEARNER));
        profFarhan = makeUser(21L, "Prof. Dr. Farhan Rahman", "farhan.rahman@insightnest.com", Set.of(Role.FACULTY));
        profLukas = makeUser(22L, "Prof. Dr. Lukas Meier", "lukas.meier@ethz.ch", Set.of(Role.FACULTY));
        repTanvir = makeUser(31L, "Tanvir Ahmed", "rep.demo@insightnest.com", Set.of(Role.UNIVERSITY_REP));
        funderTariq = makeUser(41L, "Dr. Tariq Mahmud", "funder.demo@insightnest.com", Set.of(Role.FUNDER));
        adminKamal = makeUser(1L, "Dr. Kamal Uddin", "admin@insightnest.com", Set.of(Role.ADMIN));

        farhanPaper = new FacultyMaterial();
        ReflectionTestUtils.setField(farhanPaper, "id", 201L);
        farhanPaper.setFaculty(profFarhan);
        farhanPaper.setTitle("Physics-Guided Ensemble River-Stage Forecasting with Low-Cost Ultrasonic Telemetry");
        farhanPaper.setMaterialType(FacultyMaterialType.PAPER);
        farhanPaper.setPublicationYear(2025);
        farhanPaper.setVenue("Water Resources Research");
        farhanPaper.setDoi("10.1029/2025WR038412");
        farhanPaper.setExternalUrl("https://doi.org/10.1029/2025WR038412");
        farhanPaper.setSummary("Combines solar-powered LoRaWAN ultrasonic river gauges with Muskingum-Cunge routing "
                + "and quantile gradient boosting to extend 72-hour monsoon flood warning lead times across data-sparse delta basins.");
        farhanPaper.setKeyTakeaways("Coupling physical channel routing with quantile trees cuts 48-hour river-stage MAE by 53%.");
        farhanPaper.setContentText("CONFIDENTIAL_FULL_TEXT_MARKER: Section 2 embeds differentiable Muskingum-Cunge hydrodynamic "
                + "routing with CRPS-calibrated quantile trees. Section 5 analyzes bridge-pier scour and SAR cloud occlusion.");
        farhanPaper.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(List.of(
                "1. Introduction",
                "2. Methodology",
                "3.1 Validation Splits",
                "4. Results",
                "5. Limitations"
        )));
        farhanPaper.setRequiredForContact(true);

        farhanProject = new ResearchProject();
        ReflectionTestUtils.setField(farhanProject, "id", 701L);
        farhanProject.setCreatedBy(profFarhan);
        farhanProject.setTitle("Physics-Guided Monsoon Flood Forecasting");
        farhanProject.setRequiredSkills("Python, PyTorch, Hydrological ML");
        farhanProject.setStatus(ResearchProjectStatus.OPEN);
    }

    // ─── 1. User Entity & Public Dossier Serialization Hygiene ──────────────────

    @Test
    void userJacksonSerializationNeverLeaksPasswordEmailAuthoritiesOrInternalFlagsWhenEmbedded() throws Exception {
        University uni = new University();
        ReflectionTestUtils.setField(uni, "id", 9L);
        uni.setName("BUET");

        profFarhan.setPassword("$2a$10$secretBcryptHashValueNeverExpose1234567890");
        profFarhan.setRepresentedUniversity(uni);

        Map<String, Object> publicEnvelope = Map.of(
                "project", farhanProject,
                "author", profFarhan
        );
        String rawJson = objectMapper.writeValueAsString(publicEnvelope);
        JsonNode root = objectMapper.readTree(rawJson);

        for (JsonNode userNode : List.of(root.path("author"), root.path("project").path("createdBy"))) {
            assertEquals(21L, userNode.path("id").asLong());
            assertEquals("Prof. Dr. Farhan Rahman", userNode.path("fullName").asText());
            assertTrue(userNode.path("roles").isArray());

            assertFalse(userNode.has("password"), "password must never serialize");
            assertFalse(userNode.has("email"), "email must never serialize on embedded User");
            assertFalse(userNode.has("username"), "username alias for email must never serialize");
            assertFalse(userNode.has("authorities"), "Spring Security authorities must never serialize");
            assertFalse(userNode.has("enabled"), "enabled flag must never serialize");
            assertFalse(userNode.has("enabledFlag"), "enabledFlag getter must never serialize");
            assertFalse(userNode.has("suspended"), "suspended flag must never serialize");
            assertFalse(userNode.has("representedUniversity"), "representedUniversity entity must never serialize");
            assertFalse(userNode.has("representedUniversityId"), "representedUniversityId helper must never serialize");
            assertFalse(userNode.has("accountNonExpired"), "UserDetails accountNonExpired must never serialize");
            assertFalse(userNode.has("accountNonLocked"), "UserDetails accountNonLocked must never serialize");
            assertFalse(userNode.has("credentialsNonExpired"), "UserDetails credentialsNonExpired must never serialize");
        }

        assertFalse(rawJson.contains("secretBcryptHashValueNeverExpose"));
        assertFalse(rawJson.contains("farhan.rahman@insightnest.com"));
        assertFalse(rawJson.contains("ROLE_FACULTY"));
    }

    @Test
    void publicUserResponseDtoNeverSerializesEmailOrPasswordFields() throws Exception {
        LearnerProfile lp = new LearnerProfile();
        lp.setUser(nusratLearner);
        lp.setBio("Hydrological ML scholar");
        FacultyProfile fp = new FacultyProfile();
        fp.setUser(profFarhan);
        fp.setDepartment("Civil & Water Engineering");

        PublicUserResponse dto = PublicUserResponse.from(nusratLearner, lp, fp);
        String json = objectMapper.writeValueAsString(dto);
        JsonNode tree = objectMapper.readTree(json);

        assertEquals(11L, tree.path("id").asLong());
        assertEquals("Nusrat Jahan", tree.path("fullName").asText());
        assertFalse(tree.has("email"));
        assertFalse(tree.has("password"));
        assertFalse(json.contains("nusrat.jahan@insightnest.com"));
    }

    // ─── 2. Strict Faculty-Only Inbox Priority Privacy ──────────────────────────

    @Test
    void buildFacultyInboxPriorityReturnsNullForLearnerPeerFacultyRepFunderAdminAndAnonymous() {
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(farhanPaper));

        FacultyMaterialRead verifiedRead = new FacultyMaterialRead();
        verifiedRead.setMaterial(farhanPaper);
        verifiedRead.setReader(nusratLearner);
        verifiedRead.setReviewVerified(true);
        verifiedRead.setComprehensionScore(90);
        verifiedRead.setReflectionNote("Critiqued Muskingum-Cunge channel routing and CRPS calibration.");

        FacultyInterviewSession viva = new FacultyInterviewSession();
        ReflectionTestUtils.setField(viva, "id", 801L);
        viva.setCandidate(nusratLearner);
        viva.setFaculty(profFarhan);
        viva.setStatus(InterviewSessionStatus.COMPLETED);
        viva.setOverallScore(89);
        viva.setLiteratureScore(91);
        viva.setTechnicalScore(88);
        viva.setAlignmentScore(87);
        viva.setCompletedAt(Instant.now().minus(15, ChronoUnit.MINUTES));

        when(readRepository.findByReaderAndMaterialFaculty(nusratLearner, profFarhan)).thenReturn(List.of(verifiedRead));
        lenient().when(sessionRepository.findById(801L)).thenReturn(Optional.of(viva));
        lenient().when(sessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(nusratLearner, profFarhan))
                .thenReturn(List.of(viva));
        lenient().when(turnRepository.findBySessionOrderByTurnIndexAsc(viva)).thenReturn(List.of());
        lenient().when(facultyProfileRepository.findByUser(profFarhan)).thenReturn(Optional.empty());
        lenient().when(learnerProfileRepository.findByUser(nusratLearner)).thenReturn(Optional.empty());
        lenient().when(userProfileRepository.findByUser(profFarhan)).thenReturn(Optional.empty());
        lenient().when(researchProjectRepository.findByCreatedBy(profFarhan)).thenReturn(List.of(farhanProject));

        // Non-owner viewers MUST receive null
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, nusratLearner, 801L),
                "Learner self-view must receive null");
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, arifLearner, 801L),
                "Other learner view must receive null");
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, profLukas, 801L),
                "Peer Faculty view must receive null");
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, repTanvir, 801L),
                "University Rep view must receive null");
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, funderTariq, 801L),
                "Funder view must receive null");
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, adminKamal, 801L),
                "Admin view must receive null");
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, null, 801L),
                "Anonymous view must receive null");

        // Spoofed viewer with same numeric ID as faculty but without FACULTY role must also receive null
        User nonFacultySameId = makeUser(profFarhan.getId(), "Role Downgraded", "downgraded@test.org", Set.of(Role.LEARNER));
        assertNull(gateService.buildFacultyInboxPriority(nusratLearner, profFarhan, nonFacultySameId, 801L),
                "Viewer without FACULTY role must receive null even if IDs match");

        // ONLY viewer.id == faculty.id with Role.FACULTY receives non-null priority
        FacultyInboxPriorityDto ownerView = gateService.buildFacultyInboxPriority(
                nusratLearner, profFarhan, profFarhan, 801L
        );
        assertNotNull(ownerView);
        assertTrue(ownerView.priorityQualified());
        assertEquals(89, ownerView.vivaScore());
    }

    @Test
    void messagingInboxAndThreadOmitFacultyPriorityAndCandidateReadinessForLearnerParticipant() {
        Conversation conv = new Conversation();
        ReflectionTestUtils.setField(conv, "id", 910L);
        conv.setInitiator(nusratLearner);
        conv.setRecipient(profFarhan);
        conv.setSubject("Hydrological telemetry inquiry");
        conv.setInterviewSessionId(801L);
        conv.setLastMessageAt(Instant.now());

        when(conversationRepository.findAllByParticipant(nusratLearner)).thenReturn(List.of(conv));
        when(conversationMessageRepository.countUnreadForUser(conv, nusratLearner)).thenReturn(0L);
        when(conversationMessageRepository.findLastMessage(eq(conv), any())).thenReturn(List.of());
        when(conversationRepository.findById(910L)).thenReturn(Optional.of(conv));
        when(conversationMessageRepository.findByConversationOrderBySentAtAsc(conv)).thenReturn(List.of());

        when(userService.getCurrentUser()).thenReturn(nusratLearner);

        Page<ConversationSummaryResponse> learnerInbox =
                messagingService.listMyConversations(PageRequest.of(0, 20), "ALL");
        assertEquals(1, learnerInbox.getTotalElements());
        assertNull(learnerInbox.getContent().get(0).facultyPriority());
        assertNull(learnerInbox.getContent().get(0).candidateReadiness());

        ConversationThreadResponse learnerThread = messagingService.getThread(910L);
        assertNull(learnerThread.facultyPriority());
        assertNull(learnerThread.candidateReadiness());
    }

    // ─── 3 & 4. Copyright Redaction & Private PDF Download Guard ────────────────

    @Test
    void facultyMaterialResponseAndHubRedactPrivateContentTextForVisitorsAndNonOwnersWhilePreservingPublicMetadata() {
        FacultyMaterialResponse redactedDto = FacultyMaterialResponse.from(farhanPaper, null, 7L, true);
        assertEquals("", redactedDto.contentText());
        assertEquals("10.1029/2025WR038412", redactedDto.doi());
        assertEquals(farhanPaper.getSummary(), redactedDto.summary());
        assertEquals(5, redactedDto.sectionOutline().size());

        when(userRepository.findById(profFarhan.getId())).thenReturn(Optional.of(profFarhan));
        when(facultyProfileRepository.findByUser(profFarhan)).thenReturn(Optional.empty());
        when(researchProjectRepository.findByCreatedBy(profFarhan)).thenReturn(List.of(farhanProject));
        when(materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(farhanPaper));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(farhanPaper));
        when(geminiChatModel.isConfigured()).thenReturn(false);

        // Anonymous visitor
        when(userService.findCurrentUser()).thenReturn(Optional.empty());
        FacultyHubResponse anonHub = materialService.getFacultyHub(profFarhan.getId());
        assertEquals("", anonHub.materials().get(0).contentText());
        assertFalse(anonHub.materials().get(0).contentText().contains("CONFIDENTIAL_FULL_TEXT_MARKER"));
        assertEquals("10.1029/2025WR038412", anonHub.materials().get(0).doi());
        assertEquals(farhanPaper.getSummary(), anonHub.materials().get(0).summary());
        assertFalse(anonHub.materials().get(0).sectionOutline().isEmpty());

        // Signed-in non-owner viewers (Learner, Peer Faculty, Rep, Funder) all receive redacted contentText
        for (User nonOwner : List.of(nusratLearner, profLukas, repTanvir, funderTariq)) {
            when(userService.findCurrentUser()).thenReturn(Optional.of(nonOwner));
            when(readRepository.findByReaderAndMaterialFaculty(nonOwner, profFarhan)).thenReturn(List.of());
            FacultyHubResponse hub = materialService.getFacultyHub(profFarhan.getId());
            assertEquals("", hub.materials().get(0).contentText(),
                    "Expected redacted contentText for viewer role " + nonOwner.getRoles());
            assertEquals("10.1029/2025WR038412", hub.materials().get(0).doi());
            assertEquals(farhanPaper.getSummary(), hub.materials().get(0).summary());
            assertEquals(5, hub.materials().get(0).sectionOutline().size());
        }

        // Owning Faculty retains private contentText
        when(userService.findCurrentUser()).thenReturn(Optional.of(profFarhan));
        when(readRepository.findByReaderAndMaterialFaculty(profFarhan, profFarhan)).thenReturn(List.of());
        FacultyHubResponse ownerHub = materialService.getFacultyHub(profFarhan.getId());
        assertTrue(ownerHub.materials().get(0).contentText().contains("CONFIDENTIAL_FULL_TEXT_MARKER"));
    }

    @Test
    void getDownloadableMaterialRejectsNonOwnerLearnerPeerFacultyRepAndFunderWith403Forbidden() throws Exception {
        Path storedPdf = tempDir.resolve("private-manuscript.pdf");
        Files.writeString(storedPdf, "%PDF-1.4 mock content");
        farhanPaper.setFileName("private-manuscript.pdf");
        farhanPaper.setFilePath(storedPdf.toString());

        when(materialRepository.findById(201L)).thenReturn(Optional.of(farhanPaper));

        for (User unauthorizedViewer : List.of(nusratLearner, arifLearner, profLukas, repTanvir, funderTariq)) {
            when(userService.getCurrentUser()).thenReturn(unauthorizedViewer);
            ApiException denied = assertThrows(
                    ApiException.class,
                    () -> materialService.getDownloadableMaterial(201L),
                    "Expected 403 FORBIDDEN for viewer " + unauthorizedViewer.getEmail()
            );
            assertEquals(HttpStatus.FORBIDDEN, denied.getStatus());
        }

        // Owning faculty & platform admin succeed
        when(userService.getCurrentUser()).thenReturn(profFarhan);
        assertSame(farhanPaper, materialService.getDownloadableMaterial(201L));

        when(userService.getCurrentUser()).thenReturn(adminKamal);
        assertSame(farhanPaper, materialService.getDownloadableMaterial(201L));
    }

    @Test
    void facultyMaterialUpdateAndDeleteThrow403ForbiddenForNonOwnerFacultyAndLearners() {
        when(materialRepository.findById(201L)).thenReturn(Optional.of(farhanPaper));

        UpdateFacultyMaterialRequest tamperReq = new UpdateFacultyMaterialRequest();
        tamperReq.setTitle("Tampered Prerequisite Title");
        tamperReq.setRequiredForContact(false);

        for (User nonOwner : List.of(nusratLearner, arifLearner, profLukas, repTanvir, funderTariq)) {
            when(userService.getCurrentUser()).thenReturn(nonOwner);

            ApiException updateDenied = assertThrows(
                    ApiException.class,
                    () -> materialService.updateMaterial(201L, tamperReq)
            );
            assertEquals(HttpStatus.FORBIDDEN, updateDenied.getStatus());

            ApiException deleteDenied = assertThrows(
                    ApiException.class,
                    () -> materialService.deleteMaterial(201L)
            );
            assertEquals(HttpStatus.FORBIDDEN, deleteDenied.getStatus());
        }

        verify(materialRepository, never()).save(any());
        verify(materialRepository, never()).delete(any());
        assertTrue(farhanPaper.isRequiredForContact());
    }

    // ─── 5. Anti-Copy-Paste Paper Review Verification ───────────────────────────

    @Test
    void paperReviewJudgeDetectsAndBlocksVerbatimAndHighOverlapAbstractCopyPaste() {
        when(userService.getCurrentUser()).thenReturn(nusratLearner);
        when(materialRepository.findById(farhanPaper.getId())).thenReturn(Optional.of(farhanPaper));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(farhanPaper));
        when(readRepository.findByReaderAndMaterialFaculty(nusratLearner, profFarhan)).thenReturn(List.of());

        // Exact verbatim abstract copy-paste (100% overlap)
        VerifyPaperReviewRequest exactCopy = new VerifyPaperReviewRequest(farhanPaper.getSummary());
        PaperReviewVerdictDto exactVerdict = judgeService.verifyReview(farhanPaper.getId(), exactCopy);
        assertFalse(exactVerdict.verified());
        assertTrue(exactVerdict.abstractCopyPasteDetected());
        assertFalse(exactVerdict.gateStatus().dmUnlocked());

        // Reordered / lightly padded abstract paraphrase (>= 65% token overlap, < 3 deeper methodology terms)
        String highOverlapParaphrase =
                "Across data-sparse delta basins, solar-powered LoRaWAN ultrasonic river gauges combine with "
                        + "Muskingum-Cunge routing and quantile gradient boosting to extend 72-hour monsoon flood warning lead times effectively.";
        PaperReviewVerdictDto paraphraseVerdict =
                judgeService.verifyReview(farhanPaper.getId(), new VerifyPaperReviewRequest(highOverlapParaphrase));
        assertFalse(paraphraseVerdict.verified());
        assertTrue(paraphraseVerdict.abstractCopyPasteDetected());
        assertTrue(paraphraseVerdict.comprehensionScore() <= 35);
        assertFalse(paraphraseVerdict.gateStatus().dmUnlocked());

        verify(readRepository, never()).save(any());
    }

    // ─── 6. Messaging IDOR & Prerequisite Gate Enforcement ──────────────────────

    @Test
    void messagingGetThreadAndReplyThrow403ForbiddenOnIdorAccessByThirdPartyUsers() {
        Conversation privateThread = new Conversation();
        ReflectionTestUtils.setField(privateThread, "id", 4040L);
        privateThread.setInitiator(nusratLearner);
        privateThread.setRecipient(profFarhan);
        privateThread.setSubject("Confidential thesis supervision thread");

        when(conversationRepository.findById(4040L)).thenReturn(Optional.of(privateThread));

        ReplyRequest replyReq = new ReplyRequest();
        replyReq.setBody("Unauthorized injection attempt");

        for (User intruder : List.of(arifLearner, profLukas, repTanvir, funderTariq, adminKamal)) {
            when(userService.getCurrentUser()).thenReturn(intruder);

            ApiException readDenied = assertThrows(
                    ApiException.class,
                    () -> messagingService.getThread(4040L)
            );
            assertEquals(HttpStatus.FORBIDDEN, readDenied.getStatus());

            ApiException replyDenied = assertThrows(
                    ApiException.class,
                    () -> messagingService.reply(4040L, replyReq)
            );
            assertEquals(HttpStatus.FORBIDDEN, replyDenied.getStatus());
        }

        verify(conversationMessageRepository, never()).markReadForUser(any(), any());
        verify(conversationMessageRepository, never()).save(any(ConversationMessage.class));
    }

    @Test
    void messagingStartConversationBlocksLearnerWhoHasNotVerifiedRequiredReadingsWith403Forbidden() {
        when(userService.getCurrentUser()).thenReturn(arifLearner);
        when(userRepository.findById(profFarhan.getId())).thenReturn(Optional.of(profFarhan));
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(farhanPaper));
        when(readRepository.findByReaderAndMaterialFaculty(arifLearner, profFarhan)).thenReturn(List.of());

        NewConversationRequest req = new NewConversationRequest();
        req.setRecipientId(profFarhan.getId());
        req.setSubject("Direct message bypass attempt");
        req.setBody("Trying to message without completing required DOI paper review.");

        ApiException gateDenied = assertThrows(
                ApiException.class,
                () -> messagingService.startConversation(req)
        );
        assertEquals(HttpStatus.FORBIDDEN, gateDenied.getStatus());
        verify(conversationRepository, never()).save(any());
    }

    // ─── 7. Research Project & Join Request IDOR Enforcement ────────────────────

    @Test
    void researchUpdateProjectAndUpdateStatusThrow403ForbiddenForNonOwnerFacultyAndLearners() {
        when(researchProjectRepository.findById(701L)).thenReturn(Optional.of(farhanProject));

        ResearchProjectRequest updateReq = new ResearchProjectRequest();
        updateReq.setTitle("Hijacked Project Title");
        updateReq.setDescription("Unauthorized edit");

        ResearchProjectStatusRequest statusReq = new ResearchProjectStatusRequest();
        statusReq.setStatus(ResearchProjectStatus.CLOSED);

        for (User nonOwner : List.of(profLukas, nusratLearner, arifLearner, repTanvir, funderTariq)) {
            when(userService.getCurrentUser()).thenReturn(nonOwner);

            ApiException updateEx = assertThrows(
                    ApiException.class,
                    () -> researchService.updateProject(701L, updateReq)
            );
            assertEquals(HttpStatus.FORBIDDEN, updateEx.getStatus());

            ApiException statusEx = assertThrows(
                    ApiException.class,
                    () -> researchService.updateStatus(701L, statusReq)
            );
            assertEquals(HttpStatus.FORBIDDEN, statusEx.getStatus());
        }

        verify(researchProjectRepository, never()).save(any());
        assertEquals("Physics-Guided Monsoon Flood Forecasting", farhanProject.getTitle());
    }

    @Test
    void researchUpdateJoinRequestThrows403ForbiddenForNonOwnerFacultyAndSelfApprovingLearner() {
        ResearchJoinRequest joinReq = new ResearchJoinRequest();
        ReflectionTestUtils.setField(joinReq, "id", 880L);
        joinReq.setProject(farhanProject);
        joinReq.setRequester(nusratLearner);
        joinReq.setStatus(ResearchJoinStatus.PENDING);

        when(joinRequestRepository.findById(880L)).thenReturn(Optional.of(joinReq));

        ResearchJoinStatusRequest approveReq = new ResearchJoinStatusRequest();
        approveReq.setStatus(ResearchJoinStatus.APPROVED);

        // Non-owner peer faculty, self-approving applicant learner, other learner, rep, funder -> 403 FORBIDDEN
        for (User unauthorizedActor : List.of(profLukas, nusratLearner, arifLearner, repTanvir, funderTariq)) {
            when(userService.getCurrentUser()).thenReturn(unauthorizedActor);
            ApiException ex = assertThrows(
                    ApiException.class,
                    () -> researchService.updateJoinRequest(880L, approveReq)
            );
            assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        }

        verify(joinRequestRepository, never()).save(any());
        assertEquals(ResearchJoinStatus.PENDING, joinReq.getStatus());

        // Non-owner viewing join request DTO never sees facultyPriority or candidateReadiness
        when(userService.findCurrentUser()).thenReturn(Optional.of(profLukas));
        ResearchJoinRequestResponse peerDto = researchService.toJoinResponse(joinReq);
        assertNull(peerDto.facultyPriority());
        assertNull(peerDto.candidateReadiness());
    }

    // ─── 8. Spared Login & 10-Persona Showcase Allowlist Security ───────────────

    @Test
    void personaLoginAndStandardLoginRemainSparedForValidUsersWhileRejectingArbitraryEmailsAndAdminSelfRegistration() {
        List<ShowcasePersonaDto> personas = authService.listPersonas();
        assertEquals(10, personas.size());

        when(jwtService.generateAccessToken(any(User.class))).thenReturn("access-token-ok");
        when(jwtService.generateRefreshToken(any(User.class))).thenReturn("refresh-token-ok");
        when(jwtService.extractExpiration("refresh-token-ok")).thenReturn(Instant.now().plusSeconds(3600));
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        // 1. All 10 showcase persona emails remain spared and sign in cleanly
        long uid = 100L;
        for (ShowcasePersonaDto persona : personas) {
            User u = makeUser(uid++, persona.fullName(), persona.email(), Set.of(Role.valueOf(persona.role())));
            when(userRepository.findByEmail(persona.email().toLowerCase(Locale.ROOT))).thenReturn(Optional.of(u));

            AuthResponse resp = authService.personaLogin(new PersonaLoginRequest(persona.email()));
            assertEquals("access-token-ok", resp.getAccessToken());
            assertEquals("refresh-token-ok", resp.getRefreshToken());
            assertEquals(persona.email(), resp.getUser().getEmail());
        }

        // 2. Standard password login remains completely spared
        when(userRepository.findByEmail("nusrat.jahan@insightnest.com")).thenReturn(Optional.of(nusratLearner));
        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class)))
                .thenReturn(new UsernamePasswordAuthenticationToken(nusratLearner.getEmail(), null, List.of()));
        LoginRequest loginReq = new LoginRequest();
        loginReq.setEmail("nusrat.jahan@insightnest.com");
        loginReq.setPassword("ValidPass#2026");
        AuthResponse standardResp = authService.login(loginReq);
        assertEquals("access-token-ok", standardResp.getAccessToken());

        // 3. Arbitrary non-showcase emails attempting passwordless persona-login receive 403 FORBIDDEN
        for (String maliciousEmail : List.of(
                "admin-hack@evil.test",
                "root@insightnest.com",
                "ceo@university.edu"
        )) {
            ApiException denied = assertThrows(
                    ApiException.class,
                    () -> authService.personaLogin(new PersonaLoginRequest(maliciousEmail))
            );
            assertEquals(HttpStatus.FORBIDDEN, denied.getStatus());
        }

        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(eventPublisher, atLeastOnce()).publishEvent(eventCaptor.capture());
        assertTrue(eventCaptor.getAllValues().stream()
                .filter(AuditEvent.class::isInstance)
                .map(AuditEvent.class::cast)
                .anyMatch(ev -> "PERSONA_LOGIN_DENIED".equals(ev.action())
                        && "admin-hack@evil.test".equals(ev.details())));

        // 4. Suspended showcase user cannot sign in via persona-login (403 FORBIDDEN)
        User suspendedPersona = makeUser(500L, "Suspended Demo", "admin@insightnest.com", Set.of(Role.ADMIN));
        suspendedPersona.setSuspended(true);
        when(userRepository.findByEmail("admin@insightnest.com")).thenReturn(Optional.of(suspendedPersona));
        ApiException suspendedEx = assertThrows(
                ApiException.class,
                () -> authService.personaLogin(new PersonaLoginRequest("admin@insightnest.com"))
        );
        assertEquals(HttpStatus.FORBIDDEN, suspendedEx.getStatus());

        // 5. Public self-registration with ADMIN role is rejected (400 BAD_REQUEST)
        when(userRepository.existsByEmail("escalate@evil.test")).thenReturn(false);
        RegisterRequest adminReg = new RegisterRequest();
        adminReg.setFullName("Privilege Escalator");
        adminReg.setEmail("escalate@evil.test");
        adminReg.setPassword("StrongPass123!");
        adminReg.setRole("ADMIN");
        ApiException regDenied = assertThrows(
                ApiException.class,
                () -> authService.register(adminReg)
        );
        assertEquals(HttpStatus.BAD_REQUEST, regDenied.getStatus());
    }

    @Test
    void showcaseAuthToggleDisablesPersonaListingAndBlocksPersonaLoginWith403ForbiddenWhenTurnedOff() {
        authService.setShowcaseAuthEnabled(false);
        assertTrue(authService.listPersonas().isEmpty());

        ApiException ex = assertThrows(
                ApiException.class,
                () -> authService.personaLogin(new PersonaLoginRequest("nusrat.jahan@insightnest.com"))
        );
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void boundUniversityRepCannotSilentlyReassignInstitutionWhileUnboundRepCanBindOnceAndAdminCanReassign() {
        UniversityRepository uniRepo = mock(UniversityRepository.class);
        UserService realUserService = new UserService(
                userRepository, refreshTokenRepository, passwordEncoder, eventPublisher, uniRepo, null);

        University buet = new University();
        ReflectionTestUtils.setField(buet, "id", 10L);
        buet.setName("BUET");

        University tum = new University();
        ReflectionTestUtils.setField(tum, "id", 20L);
        tum.setName("TUM");

        User rep = makeUser(31L, "Tanvir Ahmed", "rep.demo@insightnest.com", Set.of(Role.UNIVERSITY_REP));
        when(userRepository.findById(31L)).thenReturn(Optional.of(rep));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(uniRepo.findById(10L)).thenReturn(Optional.of(buet));
        when(uniRepo.findById(20L)).thenReturn(Optional.of(tum));

        try {
            // 1. Unbound rep can bind once to BUET
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(rep, null, rep.getAuthorities()));
            User bound = realUserService.updateMyInstitution(10L);
            assertEquals(10L, bound.getRepresentedUniversityId());

            // 2. Re-submitting same institution is idempotent
            assertEquals(10L, realUserService.updateMyInstitution(10L).getRepresentedUniversityId());

            // 3. Reassigning to another institution or unbinding is rejected with 403
            assertEquals(HttpStatus.FORBIDDEN,
                    assertThrows(ApiException.class, () -> realUserService.updateMyInstitution(20L)).getStatus());
            assertEquals(HttpStatus.FORBIDDEN,
                    assertThrows(ApiException.class, () -> realUserService.updateMyInstitution(null)).getStatus());

            // 4. Admin can freely assign and reassign
            when(userRepository.findById(1L)).thenReturn(Optional.of(adminKamal));
            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(adminKamal, null, adminKamal.getAuthorities()));
            assertEquals(10L, realUserService.updateMyInstitution(10L).getRepresentedUniversityId());
            assertEquals(20L, realUserService.updateMyInstitution(20L).getRepresentedUniversityId());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void userCleanupDeletesUserSubscriptionsBeforeDeletingUserRow() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        when(jdbcTemplate.update(eq("DELETE FROM users WHERE id = ?"), eq(99L))).thenReturn(1);

        UserCleanupService cleanupService = new UserCleanupService(jdbcTemplate);
        assertTrue(cleanupService.deleteUserCascade(99L));

        InOrder order = inOrder(jdbcTemplate);
        order.verify(jdbcTemplate).update("DELETE FROM user_subscriptions WHERE user_id = ?", 99L);
        order.verify(jdbcTemplate).update("DELETE FROM users WHERE id = ?", 99L);
    }

    private User makeUser(Long id, String fullName, String email, Set<Role> roles) {
        User u = new User();
        ReflectionTestUtils.setField(u, "id", id);
        u.setFullName(fullName);
        u.setEmail(email);
        u.setPassword("$2a$10$mockEncodedPasswordHash");
        u.setRoles(roles);
        u.setEnabled(true);
        u.setSuspended(false);
        return u;
    }
}

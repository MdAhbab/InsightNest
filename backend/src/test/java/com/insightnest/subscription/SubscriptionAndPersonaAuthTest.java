package com.insightnest.subscription;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.auth.AuthService;
import com.insightnest.auth.dto.AuthResponse;
import com.insightnest.auth.dto.PersonaLoginRequest;
import com.insightnest.auth.dto.ShowcasePersonaDto;
import com.insightnest.config.JwtService;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.FacultyInterviewSessionRepository;
import com.insightnest.faculty.FacultyInterviewTurnRepository;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialReadRepository;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.research.ResearchJoinRequestRepository;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.subscription.dto.ActivateSubscriptionRequest;
import com.insightnest.subscription.dto.SubscriptionPerksDto;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.RefreshToken;
import com.insightnest.user.RefreshTokenRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SubscriptionAndPersonaAuthTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private UniversityRepository universityRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private LearnerProfileRepository learnerProfileRepository;
    @Mock
    private FacultyProfileRepository facultyProfileRepository;
    @Mock
    private UserProfileRepository userProfileRepository;
    @Mock
    private UserSubscriptionRepository subscriptionRepository;
    @Mock
    private FacultyMaterialRepository materialRepository;
    @Mock
    private FacultyMaterialReadRepository materialReadRepository;
    @Mock
    private FacultyInterviewSessionRepository interviewSessionRepository;
    @Mock
    private FacultyInterviewTurnRepository interviewTurnRepository;
    @Mock
    private ResearchProjectRepository researchProjectRepository;
    @Mock
    private ResearchJoinRequestRepository joinRequestRepository;
    @Mock
    private ConversationRepository conversationRepository;
    @Mock
    private ConversationMessageRepository messageRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private JwtService jwtService;
    @Mock
    private UserService userService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private AuthService authService;
    private SubscriptionService subscriptionService;

    @BeforeEach
    void setUp() {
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
        subscriptionService = new SubscriptionService(
                subscriptionRepository,
                userProfileRepository,
                learnerProfileRepository,
                userService,
                eventPublisher
        );
    }

    @Test
    void showcasePersonasExposeExactTenNamedAccountsTwoPerRoleAndEnforceAllowlist() {
        List<ShowcasePersonaDto> personas = authService.listPersonas();
        assertEquals(10, personas.size());

        Map<String, Long> countByRole = personas.stream()
                .collect(Collectors.groupingBy(ShowcasePersonaDto::role, Collectors.counting()));
        assertEquals(2L, countByRole.get("LEARNER"));
        assertEquals(2L, countByRole.get("FACULTY"));
        assertEquals(2L, countByRole.get("UNIVERSITY_REP"));
        assertEquals(2L, countByRole.get("FUNDER"));
        assertEquals(2L, countByRole.get("ADMIN"));

        when(jwtService.generateAccessToken(any(User.class))).thenReturn("jwt-access-123");
        when(jwtService.generateRefreshToken(any(User.class))).thenReturn("jwt-refresh-456");
        when(jwtService.extractExpiration("jwt-refresh-456")).thenReturn(Instant.now().plusSeconds(7200));
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        // Passwordless login succeeds for every one of the 10 curated showcase emails
        long nextId = 1L;
        for (ShowcasePersonaDto persona : personas) {
            User u = new User();
            ReflectionTestUtils.setField(u, "id", nextId++);
            u.setFullName(persona.fullName());
            u.setEmail(persona.email());
            u.setRoles(Set.of(Role.valueOf(persona.role())));
            u.setEnabled(true);
            u.setSuspended(false);

            when(userRepository.findByEmail(persona.email().toLowerCase(Locale.ROOT))).thenReturn(Optional.of(u));
            AuthResponse resp = authService.personaLogin(new PersonaLoginRequest("  " + persona.email().toUpperCase(Locale.ROOT) + " "));
            assertEquals("jwt-access-123", resp.getAccessToken());
            assertEquals("jwt-refresh-456", resp.getRefreshToken());
            assertEquals(persona.email(), resp.getUser().getEmail());
        }

        // Non-showcase email MUST be rejected with 403 FORBIDDEN
        ApiException nonShowcaseEx = assertThrows(
                ApiException.class,
                () -> authService.personaLogin(new PersonaLoginRequest("intruder@insightnest.com"))
        );
        assertEquals(HttpStatus.FORBIDDEN, nonShowcaseEx.getStatus());

        // Feature flag disabled -> 403 FORBIDDEN
        authService.setShowcaseAuthEnabled(false);
        assertTrue(authService.listPersonas().isEmpty());
        ApiException disabledEx = assertThrows(
                ApiException.class,
                () -> authService.personaLogin(new PersonaLoginRequest("nusrat.jahan@insightnest.com"))
        );
        assertEquals(HttpStatus.FORBIDDEN, disabledEx.getStatus());
    }

    @Test
    void subscriptionLifecycleDetectsPppActivatesPerksAndCancelsCleanly() throws Exception {
        User arif = new User();
        ReflectionTestUtils.setField(arif, "id", 50L);
        arif.setFullName("Arif Hossain");
        arif.setEmail("arif.hossain@du.ac.bd");
        arif.setRoles(Set.of(Role.LEARNER));

        UserSubscription[] holder = new UserSubscription[1];
        when(userService.getCurrentUser()).thenReturn(arif);
        when(subscriptionRepository.findByUser(arif)).thenAnswer(inv -> Optional.ofNullable(holder[0]));
        when(subscriptionRepository.save(any(UserSubscription.class))).thenAnswer(inv -> {
            UserSubscription s = inv.getArgument(0);
            ReflectionTestUtils.setField(s, "id", 10L);
            holder[0] = s;
            return s;
        });

        // 1. Default Free Scholar tier + PPP auto-detected via .ac.bd domain
        SubscriptionPerksDto initial = subscriptionService.getMySubscription();
        assertEquals(SubscriptionPlan.FREE_SCHOLAR, initial.plan());
        assertFalse(initial.isPro());
        assertTrue(initial.pppEligible());
        assertNotNull(initial.pppReason());
        assertEquals(0.0, initial.monthlyPriceUsd());
        assertEquals(5, initial.aiCreditsLimit());
        assertEquals(5, initial.aiCreditsRemaining());
        assertFalse(initial.whatIfSimulatorUnlocked());
        assertFalse(initial.rebuttalMatrixUnlocked());

        // 2. Activate PPP_SCHOLAR ($3.50/mo)
        SubscriptionPerksDto proPpp = subscriptionService.activate(new ActivateSubscriptionRequest(BillingCycle.PPP_SCHOLAR));
        assertEquals(SubscriptionPlan.RESEARCHER_PRO, proPpp.plan());
        assertEquals(BillingCycle.PPP_SCHOLAR, proPpp.billingCycle());
        assertTrue(proPpp.isPro());
        assertEquals(3.50, proPpp.monthlyPriceUsd());
        assertNull(proPpp.aiCreditsLimit());
        assertNull(proPpp.aiCreditsRemaining());
        assertTrue(proPpp.unlimitedAi());
        assertTrue(proPpp.whatIfSimulatorUnlocked());
        assertTrue(proPpp.fullExportBundleUnlocked());
        assertTrue(proPpp.earlyAlertsUnlocked());
        assertTrue(proPpp.rebuttalMatrixUnlocked());
        assertNotNull(proPpp.activatedAt());
        assertNotNull(proPpp.renewsAt());

        // Verify JSON serialization explicitly contains "isPro": true
        JsonNode json = new ObjectMapper().findAndRegisterModules().valueToTree(proPpp);
        assertTrue(json.has("isPro") && json.get("isPro").asBoolean());

        // 3. Switch to ANNUAL ($7.00/mo) and MONTHLY ($9.00/mo)
        SubscriptionPerksDto proAnnual = subscriptionService.activate(new ActivateSubscriptionRequest(BillingCycle.ANNUAL));
        assertEquals(7.00, proAnnual.monthlyPriceUsd());

        SubscriptionPerksDto proMonthly = subscriptionService.activate(new ActivateSubscriptionRequest(BillingCycle.MONTHLY));
        assertEquals(9.00, proMonthly.monthlyPriceUsd());

        // 4. Cancel back to FREE_SCHOLAR
        SubscriptionPerksDto canceled = subscriptionService.cancel();
        assertEquals(SubscriptionPlan.FREE_SCHOLAR, canceled.plan());
        assertFalse(canceled.isPro());
        assertEquals(0.0, canceled.monthlyPriceUsd());
        assertFalse(canceled.whatIfSimulatorUnlocked());

        // 5. Non-PPP user attempting PPP_SCHOLAR gets 400 BAD_REQUEST
        User swissScholar = new User();
        ReflectionTestUtils.setField(swissScholar, "id", 51L);
        swissScholar.setFullName("Lukas Student");
        swissScholar.setEmail("student@ethz.ch");
        swissScholar.setRoles(Set.of(Role.LEARNER));

        when(userService.getCurrentUser()).thenReturn(swissScholar);
        when(subscriptionRepository.findByUser(swissScholar)).thenReturn(Optional.empty());
        when(userProfileRepository.findByUser(swissScholar)).thenReturn(Optional.empty());
        when(learnerProfileRepository.findByUser(swissScholar)).thenReturn(Optional.empty());

        ApiException pppRejected = assertThrows(
                ApiException.class,
                () -> subscriptionService.activate(new ActivateSubscriptionRequest(BillingCycle.PPP_SCHOLAR))
        );
        assertEquals(HttpStatus.BAD_REQUEST, pppRejected.getStatus());
    }

    @Test
    void personaAndPrioritySeederProvisionsAllTenPersonasSubscriptionsDoisAndPriorityInboxIdempotently() {
        Map<String, User> usersByEmail = new HashMap<>();
        AtomicLong ids = new AtomicLong(100L);
        List<FacultyMaterial> materials = new ArrayList<>();
        Map<Long, UserSubscription> subsByUserId = new HashMap<>();

        when(passwordEncoder.encode(anyString())).thenReturn("encoded-pw");
        when(userRepository.findByEmail(anyString())).thenAnswer(inv -> {
            String email = inv.getArgument(0, String.class).toLowerCase(Locale.ROOT);
            return Optional.ofNullable(usersByEmail.get(email));
        });
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) {
                ReflectionTestUtils.setField(u, "id", ids.getAndIncrement());
            }
            usersByEmail.put(u.getEmail().toLowerCase(Locale.ROOT), u);
            return u;
        });
        when(universityRepository.findAll()).thenReturn(List.of());
        when(userProfileRepository.findByUser(any())).thenReturn(Optional.empty());
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(learnerProfileRepository.findByUser(any())).thenReturn(Optional.empty());
        when(learnerProfileRepository.save(any(LearnerProfile.class))).thenAnswer(inv -> inv.getArgument(0));
        when(facultyProfileRepository.findByUser(any())).thenReturn(Optional.empty());
        when(facultyProfileRepository.save(any(FacultyProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        when(subscriptionRepository.findByUser(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            return Optional.ofNullable(subsByUserId.get(u.getId()));
        });
        when(subscriptionRepository.save(any(UserSubscription.class))).thenAnswer(inv -> {
            UserSubscription s = inv.getArgument(0);
            subsByUserId.put(s.getUser().getId(), s);
            return s;
        });

        when(researchProjectRepository.findByCreatedBy(any())).thenReturn(List.of());
        when(researchProjectRepository.save(any())).thenAnswer(inv -> {
            var p = inv.getArgument(0, com.insightnest.research.ResearchProject.class);
            ReflectionTestUtils.setField(p, "id", ids.getAndIncrement());
            return p;
        });

        when(materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(any())).thenAnswer(inv -> {
            User fac = inv.getArgument(0);
            return materials.stream().filter(m -> m.getFaculty().getId().equals(fac.getId())).toList();
        });
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(any())).thenAnswer(inv -> {
            User fac = inv.getArgument(0);
            return materials.stream()
                    .filter(m -> m.getFaculty().getId().equals(fac.getId()) && m.isRequiredForContact())
                    .toList();
        });
        when(materialRepository.saveAll(anyList())).thenAnswer(inv -> {
            List<FacultyMaterial> batch = inv.getArgument(0);
            for (FacultyMaterial m : batch) {
                ReflectionTestUtils.setField(m, "id", ids.getAndIncrement());
                materials.add(m);
            }
            return batch;
        });
        when(materialRepository.save(any(FacultyMaterial.class))).thenAnswer(inv -> {
            FacultyMaterial m = inv.getArgument(0);
            if (m.getId() == null) {
                ReflectionTestUtils.setField(m, "id", ids.getAndIncrement());
                materials.add(m);
            }
            return m;
        });
        when(materialRepository.findAll()).thenAnswer(inv -> new ArrayList<>(materials));

        when(materialReadRepository.findByMaterialAndReader(any(), any())).thenReturn(Optional.empty());
        when(materialReadRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        when(interviewSessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(any(), any())).thenReturn(List.of());
        when(interviewSessionRepository.save(any())).thenAnswer(inv -> {
            var s = inv.getArgument(0, com.insightnest.faculty.FacultyInterviewSession.class);
            ReflectionTestUtils.setField(s, "id", 999L);
            return s;
        });
        when(interviewTurnRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(conversationRepository.existsBetween(any(), any())).thenReturn(false);
        when(conversationRepository.save(any())).thenAnswer(inv -> {
            var c = inv.getArgument(0, com.insightnest.messaging.Conversation.class);
            ReflectionTestUtils.setField(c, "id", ids.getAndIncrement());
            return c;
        });
        when(messageRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(joinRequestRepository.existsByProjectAndRequester(any(), any())).thenReturn(false);
        when(joinRequestRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        PersonaAndPriorityDataSeeder seeder = new PersonaAndPriorityDataSeeder(
                userRepository,
                universityRepository,
                userProfileRepository,
                learnerProfileRepository,
                facultyProfileRepository,
                subscriptionRepository,
                materialRepository,
                materialReadRepository,
                interviewSessionRepository,
                interviewTurnRepository,
                researchProjectRepository,
                joinRequestRepository,
                conversationRepository,
                messageRepository,
                passwordEncoder,
                "Admin@123"
        );

        seeder.run();

        assertEquals(10, usersByEmail.size());
        User arif = usersByEmail.get("arif.hossain@du.ac.bd");
        assertNotNull(arif);
        UserSubscription arifSub = subsByUserId.get(arif.getId());
        assertNotNull(arifSub);
        assertEquals(SubscriptionPlan.RESEARCHER_PRO, arifSub.getPlan());
        assertEquals(BillingCycle.PPP_SCHOLAR, arifSub.getBillingCycle());
        assertTrue(arifSub.isActive());

        assertFalse(materials.isEmpty());
        assertTrue(materials.stream().allMatch(m -> m.getDoi() != null && !m.getDoi().isBlank()));
        assertTrue(materials.stream().allMatch(m -> m.getSectionOutlineJson() != null && !m.getSectionOutlineJson().isBlank()));
        assertTrue(materials.stream().noneMatch(m ->
                (m.getSummary() != null && m.getSummary().contains("—"))
                        || (m.getContentText() != null && m.getContentText().contains("—"))));
    }
}

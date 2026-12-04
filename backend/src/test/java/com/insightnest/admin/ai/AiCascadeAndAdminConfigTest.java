package com.insightnest.admin.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.admin.ai.dto.AdminAiConfigDto;
import com.insightnest.admin.ai.dto.AdminAiProbeResponse;
import com.insightnest.admin.ai.dto.ModelHealthEntryDto;
import com.insightnest.admin.ai.dto.UpdateAdminAiConfigRequest;
import com.insightnest.agent.llm.AgentLlmProperties;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.GroqChatModel;
import com.insightnest.agent.llm.OllamaChatModel;
import com.insightnest.agent.llm.OpenAiChatModel;
import com.insightnest.agent.llm.ResilientChatModel;
import com.insightnest.aiworkflow.AgenticLlmGateway;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.discovery.ClassicalMlSearchEngine;
import com.insightnest.faculty.FacultyGateService;
import com.insightnest.faculty.FacultyInterviewSession;
import com.insightnest.faculty.FacultyInterviewSessionRepository;
import com.insightnest.faculty.FacultyInterviewService;
import com.insightnest.faculty.FacultyInterviewTurn;
import com.insightnest.faculty.FacultyInterviewTurnRepository;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialReadRepository;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.faculty.FacultyMaterialType;
import com.insightnest.faculty.InterviewSessionStatus;
import com.insightnest.faculty.InterviewSpeaker;
import com.insightnest.faculty.PaperReviewJudgeService;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.InterviewReplyRequest;
import com.insightnest.faculty.dto.InterviewSessionResponse;
import com.insightnest.faculty.dto.PaperReviewVerdictDto;
import com.insightnest.faculty.dto.VerifyPaperReviewRequest;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.publishing.ResearcherAssistService;
import com.insightnest.publishing.dto.AssistMode;
import com.insightnest.publishing.dto.ResearcherAssistRequest;
import com.insightnest.publishing.dto.ResearcherAssistResponse;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiCascadeAndAdminConfigTest {

    // Synthetic placeholder keys ONLY (never real secrets)
    private static final String FAKE_AQ_KEY = "AQ.Ab8RN6SyntheticTestKey0000MEJw";
    private static final String FAKE_AIZA_KEY = "AIzaSySyntheticStudioKey1111ABCD";
    private static final String FAKE_GROQ_PRIMARY = "gsk_SyntheticGroqPrimaryKey2222WXYZ";
    private static final String FAKE_GROQ_FALLBACK = "gsk_SyntheticGroqFallbackKey3333LMNO";

    @Mock private AiRuntimeConfigRepository configRepository;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private UserService userService;
    @Mock private FacultyInterviewSessionRepository sessionRepository;
    @Mock private FacultyInterviewTurnRepository turnRepository;
    @Mock private FacultyMaterialRepository materialRepository;
    @Mock private FacultyMaterialReadRepository materialReadRepository;
    @Mock private FacultyProfileRepository facultyProfileRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private FacultyGateService gateService;

    private ObjectMapper objectMapper;
    private AiSecretCipher cipher;
    private AgentLlmProperties llmProperties;
    private MutableClock clock;
    private AtomicReference<AiRuntimeConfig> storedRow;

    private record RecordedCall(String url, String body, Map<String, String> headers, Duration timeout) {}

    private static final class MutableClock extends Clock {
        private Instant current;

        MutableClock(Instant initial) {
            this.current = initial;
        }

        void advance(Duration delta) {
            this.current = this.current.plus(delta);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        cipher = new AiSecretCipher("unit-test-jwt-secret-with-at-least-32-characters!");
        llmProperties = new AgentLlmProperties();
        clock = new MutableClock(Instant.parse("2026-12-04T06:00:00Z"));
        storedRow = new AtomicReference<>(null);

        lenient().when(configRepository.findById(AiRuntimeConfig.SINGLETON_ID))
                .thenAnswer(inv -> Optional.ofNullable(storedRow.get()));
        lenient().when(configRepository.save(any(AiRuntimeConfig.class)))
                .thenAnswer(inv -> {
                    AiRuntimeConfig saved = inv.getArgument(0);
                    storedRow.set(saved);
                    return saved;
                });
    }

    @Test
    void aesGcmCipherEncryptsWithRandomIvDetectsTamperingAndMasksKeysCleanly() {
        String enc1 = cipher.encrypt(FAKE_AQ_KEY);
        String enc2 = cipher.encrypt(FAKE_AQ_KEY);

        assertNotNull(enc1);
        assertNotNull(enc2);
        assertTrue(enc1.startsWith("v1:"));
        assertNotEquals(enc1, enc2, "Random 12-byte GCM IV must yield distinct ciphertexts");
        assertFalse(enc1.contains("Ab8RN6"), "Ciphertext must never leak plaintext substring");

        assertEquals(FAKE_AQ_KEY, cipher.decrypt(enc1));
        assertEquals(FAKE_AQ_KEY, cipher.decrypt(enc2));

        // Tamper with last character -> GCM auth tag verification fails safely -> returns null
        String tampered = enc1.substring(0, enc1.length() - 2) + (enc1.endsWith("AA") ? "BB" : "AA");
        assertNull(cipher.decrypt(tampered), "Tampered AES-GCM payload must fail authentication");

        // Different JWT secret cannot decrypt
        AiSecretCipher otherSecretCipher = new AiSecretCipher("completely-different-jwt-secret-key-0000");
        assertNull(otherSecretCipher.decrypt(enc1));

        // Exact masking format required by Admin Studio UI
        assertEquals("AQ.Ab8...MEJw", AiSecretCipher.maskKey(FAKE_AQ_KEY));
        assertEquals("AIzaSy...ABCD", AiSecretCipher.maskKey(FAKE_AIZA_KEY));
        assertEquals("gsk_Sy...WXYZ", AiSecretCipher.maskKey(FAKE_GROQ_PRIMARY));
        assertNull(AiSecretCipher.maskKey(null));
        assertNull(AiSecretCipher.maskKey("   "));
        assertEquals("****", AiSecretCipher.maskKey("abcd"));
    }

    @Test
    void adminConfigInheritsEnvSupportsExplicitClearNeverExposesRawKeysAndAuditsUpdates() throws Exception {
        llmProperties.getGemini().setApiKey(FAKE_AIZA_KEY);
        llmProperties.getGroq().setApiKey(FAKE_GROQ_PRIMARY);

        AiProviderCascadeService service = new AiProviderCascadeService(
                configRepository, cipher, llmProperties, objectMapper, eventPublisher, userService,
                (url, body, headers, timeout) -> new AiProviderCascadeService.AiHttpResponse(200, "{}"),
                clock
        );
        AdminAiConfigController controller = new AdminAiConfigController(service);

        PreAuthorize preAuth = AdminAiConfigController.class.getAnnotation(PreAuthorize.class);
        assertNotNull(preAuth, "AdminAiConfigController must enforce @PreAuthorize");
        assertEquals("hasRole('ADMIN')", preAuth.value());

        // 1. Fresh state inherits .env keys and masks them
        AdminAiConfigDto initial = controller.getConfig();
        assertTrue(initial.enabled());
        assertEquals(List.of("gemini", "groq", "openai", "ollama"), initial.providerOrder());
        assertTrue(initial.geminiPrimaryConfigured());
        assertEquals("AIzaSy...ABCD", initial.geminiPrimaryKeyMasked());
        assertTrue(initial.groqPrimaryConfigured());
        assertEquals("gsk_Sy...WXYZ", initial.groqPrimaryKeyMasked());
        assertEquals(10, initial.availableGeminiCatalog().size());
        assertTrue(initial.availableGeminiCatalog().contains("gemini-2.5-flash"));
        assertTrue(initial.availableGeminiCatalog().contains("gemini-3.8-flash-lite"));
        assertEquals(6, initial.availableGroqCatalog().size());
        assertTrue(initial.availableGroqCatalog().contains("llama-3.3-70b-versatile"));

        String initialJson = objectMapper.writeValueAsString(initial);
        assertFalse(initialJson.contains(FAKE_AIZA_KEY));
        assertFalse(initialJson.contains(FAKE_GROQ_PRIMARY));

        // 2. Admin overrides Gemini primary with AQ. key and clears Groq primary (must NOT snap back to .env!)
        AdminAiConfigDto updated = controller.updateConfig(new UpdateAdminAiConfigRequest(
                true,
                List.of("gemini", "groq"),
                FAKE_AQ_KEY,
                false,
                null,
                false,
                null,
                true,
                FAKE_GROQ_FALLBACK,
                false,
                List.of("gemini-2.5-flash", "gemini-3.8-flash"),
                List.of("llama-3.3-70b-versatile"),
                0.35,
                25
        ));

        assertTrue(updated.geminiPrimaryConfigured());
        assertEquals("AQ.Ab8...MEJw", updated.geminiPrimaryKeyMasked());
        assertFalse(updated.groqPrimaryConfigured(), "Explicit clearGroqPrimaryKey must suppress .env fallback");
        assertNull(updated.groqPrimaryKeyMasked());
        assertTrue(updated.groqFallbackConfigured());
        assertEquals("gsk_Sy...LMNO", updated.groqFallbackKeyMasked());
        assertEquals(0.35, updated.temperature(), 1e-6);
        assertEquals(25, updated.timeoutSeconds());
        assertNotNull(updated.updatedAt());

        // Verify encrypted at rest in AiRuntimeConfig entity
        assertNotNull(storedRow.get());
        assertNotEquals(FAKE_AQ_KEY, storedRow.get().getGeminiPrimaryKeyEnc());
        assertEquals(FAKE_AQ_KEY, cipher.decrypt(storedRow.get().getGeminiPrimaryKeyEnc()));

        // Verify serialized response and AuditEvent contain zero raw secrets
        String updatedJson = objectMapper.writeValueAsString(updated);
        assertFalse(updatedJson.contains(FAKE_AQ_KEY));
        assertFalse(updatedJson.contains(FAKE_GROQ_FALLBACK));

        ArgumentCaptor<AuditEvent> auditCaptor = ArgumentCaptor.forClass(AuditEvent.class);
        verify(eventPublisher).publishEvent(auditCaptor.capture());
        assertEquals("AI_CONFIG_UPDATED", auditCaptor.getValue().action());
        assertFalse(auditCaptor.getValue().details().contains(FAKE_AQ_KEY));
    }

    @Test
    void aqKeyRoutesToVertexExpressFirstFallsBackToStudioOn4xxWhileAizaCallsStudioDirectly() {
        List<RecordedCall> calls = new ArrayList<>();

        AiProviderCascadeService service = new AiProviderCascadeService(
                configRepository, cipher, llmProperties, objectMapper, eventPublisher, userService,
                (url, body, headers, timeout) -> {
                    calls.add(new RecordedCall(url, body, headers, timeout));
                    if (url.startsWith("https://aiplatform.googleapis.com/") && calls.size() == 1) {
                        // Scenario 1: AQ. succeeds directly on Vertex Express
                        return new AiProviderCascadeService.AiHttpResponse(200, geminiJson("Vertex Express reply"));
                    }
                    if (url.startsWith("https://aiplatform.googleapis.com/")) {
                        // Scenario 2: AQ. gets 400 on Vertex Express -> triggers Studio fallback
                        return new AiProviderCascadeService.AiHttpResponse(400, "{\"error\":\"Express project mismatch\"}");
                    }
                    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
                        return new AiProviderCascadeService.AiHttpResponse(200, geminiJson("AI Studio reply"));
                    }
                    return new AiProviderCascadeService.AiHttpResponse(500, "unexpected");
                },
                clock
        );

        // 1. AQ. key -> Vertex Express succeeds on first hop
        service.updateAdminConfig(new UpdateAdminAiConfigRequest(
                true, List.of("gemini"), FAKE_AQ_KEY, false, null, false,
                null, false, null, false, List.of("gemini-2.5-flash"), null, 0.4, 30
        ));
        var out1 = service.executeCascade("sys", "hello");
        assertEquals("Vertex Express reply", out1.text());
        assertEquals("vertex-express", out1.endpointMode());
        assertEquals(1, calls.size());
        assertTrue(calls.get(0).url().startsWith(
                "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=AQ."
        ));
        assertTrue(calls.get(0).headers().isEmpty());

        // 2. AQ. key -> Vertex returns 400 -> automatically falls back to generativelanguage with x-goog-api-key
        var out2 = service.executeCascade("sys", "hello again");
        assertEquals("AI Studio reply", out2.text());
        assertEquals("generativelanguage-fallback", out2.endpointMode());
        assertEquals(3, calls.size());
        assertEquals("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", calls.get(2).url());
        assertEquals(FAKE_AQ_KEY, calls.get(2).headers().get("x-goog-api-key"));

        // 3. AIza key -> calls generativelanguage directly without touching aiplatform
        calls.clear();
        service.updateAdminConfig(new UpdateAdminAiConfigRequest(
                true, List.of("gemini"), FAKE_AIZA_KEY, false, null, false,
                null, false, null, false, List.of("gemini-2.5-flash-lite"), null, 0.4, 30
        ));
        var out3 = service.executeCascade("sys", "studio direct");
        assertEquals("AI Studio reply", out3.text());
        assertEquals("generativelanguage", out3.endpointMode());
        assertEquals(1, calls.size());
        assertEquals("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent", calls.get(0).url());
        assertEquals(FAKE_AIZA_KEY, calls.get(0).headers().get("x-goog-api-key"));
    }

    @Test
    void cascadesAcross404And429And401FromGeminiToGroqEnforcesCooldownsAndResetsOnKeyUpdate() {
        List<RecordedCall> calls = new ArrayList<>();

        AiProviderCascadeService service = new AiProviderCascadeService(
                configRepository, cipher, llmProperties, objectMapper, eventPublisher, userService,
                (url, body, headers, timeout) -> {
                    calls.add(new RecordedCall(url, body, headers, timeout));
                    String googKey = headers.getOrDefault("x-goog-api-key", "");
                    if ("AIzaInvalidFallbackKey9999ZZZZ".equals(googKey)) {
                        return new AiProviderCascadeService.AiHttpResponse(401, "{\"error\":\"unauthorized key\"}");
                    }
                    if (url.contains("gemini-3.8-flash:")) {
                        return new AiProviderCascadeService.AiHttpResponse(404, "{\"error\":\"model gemini-3.8-flash not found\"}");
                    }
                    if (url.contains("gemini-2.5-flash:") && FAKE_AIZA_KEY.equals(googKey)) {
                        return new AiProviderCascadeService.AiHttpResponse(429, "{\"error\":\"free quota exhausted\"}");
                    }
                    if (url.equals("https://api.groq.com/openai/v1/chat/completions")) {
                        if (body.contains("\"llama-3.3-70b-versatile\"")) {
                            return new AiProviderCascadeService.AiHttpResponse(429, "{\"error\":\"groq rate limit\"}");
                        }
                        if (body.contains("\"qwen/qwen3-32b\"")) {
                            return new AiProviderCascadeService.AiHttpResponse(
                                    200,
                                    groqJson("<think>evaluating cascade</think>Verified via Groq Qwen3 fallback.")
                            );
                        }
                    }
                    return new AiProviderCascadeService.AiHttpResponse(500, "unexpected route");
                },
                clock
        );

        service.updateAdminConfig(new UpdateAdminAiConfigRequest(
                true,
                List.of("gemini", "groq"),
                FAKE_AIZA_KEY,
                false,
                "AIzaInvalidFallbackKey9999ZZZZ",
                false,
                FAKE_GROQ_PRIMARY,
                false,
                null,
                false,
                List.of("gemini-3.8-flash", "gemini-2.5-flash"),
                List.of("llama-3.3-70b-versatile", "qwen/qwen3-32b"),
                0.3,
                45
        ));

        // First call cascades:
        // 1. gemini/primary/gemini-3.8-flash -> 404 (15m cooldown)
        // 2. gemini/primary/gemini-2.5-flash -> 429 (90s cooldown)
        // 3. gemini/fallback/gemini-3.8-flash -> 401 -> ENTIRE (gemini, fallback) slot gets 10m cooldown (gemini-2.5-flash on fallback is skipped!)
        // 4. groq/primary/llama-3.3-70b-versatile -> 429 (90s cooldown)
        // 5. groq/primary/qwen/qwen3-32b -> 200 OK (<think> stripped!)
        var first = service.executeCascade("Academic system", "Explain Muskingum routing");
        assertEquals("Verified via Groq Qwen3 fallback.", first.text());
        assertEquals("groq", first.provider());
        assertEquals("qwen/qwen3-32b", first.model());
        assertEquals(5, calls.size());
        assertEquals(Duration.ofSeconds(12), calls.get(0).timeout(), "Cascade hop timeout must cap at snappy 12s");

        // Verify modelHealth cooldown durations (900s for 404, 90s for 429, 600s for 401 slot)
        AdminAiConfigDto statusAfterFirst = service.getAdminConfig();
        assertEquals(1L, statusAfterFirst.totalCallsSucceeded());
        assertEquals(4L, statusAfterFirst.totalFallbacksTriggered());
        assertEquals("groq", statusAfterFirst.lastActiveProvider());
        assertEquals("qwen/qwen3-32b", statusAfterFirst.lastActiveModel());

        Map<String, ModelHealthEntryDto> healthByKey = statusAfterFirst.modelHealth().stream()
                .collect(java.util.stream.Collectors.toMap(
                        h -> h.provider() + "|" + h.keySlot() + "|" + h.model(),
                        h -> h
                ));
        assertEquals(900L, healthByKey.get("gemini|primary|gemini-3.8-flash").cooldownRemainingSeconds());
        assertEquals(90L, healthByKey.get("gemini|primary|gemini-2.5-flash").cooldownRemainingSeconds());
        assertEquals(600L, healthByKey.get("gemini|fallback|gemini-3.8-flash").cooldownRemainingSeconds());
        assertEquals(600L, healthByKey.get("gemini|fallback|gemini-2.5-flash").cooldownRemainingSeconds());
        assertEquals(90L, healthByKey.get("groq|primary|llama-3.3-70b-versatile").cooldownRemainingSeconds());
        assertFalse(healthByKey.get("groq|primary|qwen/qwen3-32b").coolingDown());

        // Second call 15s later skips ALL 5 cooling-down entries and hits qwen/qwen3-32b in 1 HTTP request!
        calls.clear();
        clock.advance(Duration.ofSeconds(15));
        var second = service.executeCascade("Academic system", "Second query");
        assertEquals("Verified via Groq Qwen3 fallback.", second.text());
        assertEquals(1, calls.size(), "All cooling-down models/keys must be skipped without HTTP calls");

        // Advance another 80s (total 95s): 90s 429 cooldown expires, while 15m 404 & 10m 401 remain active
        clock.advance(Duration.ofSeconds(80));
        AdminAiConfigDto after95s = service.getAdminConfig();
        Map<String, ModelHealthEntryDto> healthAfter95s = after95s.modelHealth().stream()
                .collect(java.util.stream.Collectors.toMap(
                        h -> h.provider() + "|" + h.keySlot() + "|" + h.model(),
                        h -> h
                ));
        assertTrue(healthAfter95s.get("gemini|primary|gemini-3.8-flash").coolingDown(), "404 15m cooldown still active");
        assertFalse(healthAfter95s.get("gemini|primary|gemini-2.5-flash").coolingDown(), "429 90s cooldown expired");
        assertTrue(healthAfter95s.get("gemini|fallback|gemini-2.5-flash").coolingDown(), "401 10m cooldown still active");

        // Updating fallback key via PUT resets cooldown on (gemini, fallback) immediately
        AdminAiConfigDto afterKeyFix = service.updateAdminConfig(new UpdateAdminAiConfigRequest(
                null, null, null, null, FAKE_AQ_KEY, false, null, null, null, null, null, null, null, null
        ));
        boolean fallbackCooling = afterKeyFix.modelHealth().stream()
                .filter(h -> "gemini".equals(h.provider()) && "fallback".equals(h.keySlot()))
                .anyMatch(ModelHealthEntryDto::coolingDown);
        assertFalse(fallbackCooling, "Updating a key slot must immediately clear its cooldown");
    }

    @Test
    void liveProbeCapsAtMaxFourAttemptsWithSixSecondTimeoutAndStopsOnFirstSuccess() {
        List<RecordedCall> calls = new ArrayList<>();

        AiProviderCascadeService failingService = new AiProviderCascadeService(
                configRepository, cipher, llmProperties, objectMapper, eventPublisher, userService,
                (url, body, headers, timeout) -> {
                    calls.add(new RecordedCall(url, body, headers, timeout));
                    return new AiProviderCascadeService.AiHttpResponse(429, "{\"error\":\"rate limited\"}");
                },
                clock
        );
        failingService.updateAdminConfig(new UpdateAdminAiConfigRequest(
                true, List.of("gemini", "groq"), FAKE_AIZA_KEY, false, null, false,
                FAKE_GROQ_PRIMARY, false, null, false,
                AiProviderCascadeService.AVAILABLE_GEMINI_CATALOG,
                AiProviderCascadeService.AVAILABLE_GROQ_CATALOG,
                0.4, 30
        ));

        AdminAiProbeResponse failedProbe = failingService.probeLiveCascade();
        assertFalse(failedProbe.anyLiveProviderSucceeded());
        assertEquals(4, failedProbe.attempts().size(), "Live probe must cap at max 4 attempts");
        assertEquals(Duration.ofSeconds(6), calls.get(0).timeout(), "Live probe must use 6s per-attempt timeout");

        // Now simulate 1st attempt failing (404) and 2nd attempt succeeding
        calls.clear();
        failingService.resetAllCooldowns();
        AiProviderCascadeService recoveringService = new AiProviderCascadeService(
                configRepository, cipher, llmProperties, objectMapper, eventPublisher, userService,
                (url, body, headers, timeout) -> {
                    calls.add(new RecordedCall(url, body, headers, timeout));
                    if (calls.size() == 1) {
                        return new AiProviderCascadeService.AiHttpResponse(404, "{\"error\":\"preview unavailable\"}");
                    }
                    return new AiProviderCascadeService.AiHttpResponse(200, geminiJson("InsightNest Gemini 2.5 Flash Lite ready."));
                },
                clock
        );

        AdminAiProbeResponse okProbe = recoveringService.probeLiveCascade();
        assertTrue(okProbe.anyLiveProviderSucceeded());
        assertEquals("gemini", okProbe.resolvedProvider());
        assertEquals("gemini-2.5-flash-lite", okProbe.resolvedModel());
        assertEquals("InsightNest Gemini 2.5 Flash Lite ready.", okProbe.sampleReply());
        assertEquals(2, okProbe.attempts().size());
        assertFalse(okProbe.attempts().get(0).success());
        assertTrue(okProbe.attempts().get(1).success());
    }

    @Test
    void wiredServicesTranslateMultiTurnHistoryToGroqAndPreserveGracefulLocalFallbacks() throws Exception {
        List<RecordedCall> calls = new ArrayList<>();

        AiProviderCascadeService cascadeService = new AiProviderCascadeService(
                configRepository, cipher, llmProperties, objectMapper, eventPublisher, userService,
                (url, body, headers, timeout) -> {
                    calls.add(new RecordedCall(url, body, headers, timeout));
                    if (url.contains("generativelanguage.googleapis.com")) {
                        return new AiProviderCascadeService.AiHttpResponse(429, "{\"error\":\"gemini quota\"}");
                    }
                    if (url.contains("api.groq.com")) {
                        if (body.contains("comprehensionScore")) {
                            return new AiProviderCascadeService.AiHttpResponse(200, groqJson(
                                    "{\"comprehensionScore\":88,\"matchedSections\":[\"1. Introduction\",\"2. Methodology\"],"
                                            + "\"missingSections\":[],\"feedback\":\"Rigorous critique of Muskingum routing and CRPS splits.\"}"
                            ));
                        }
                        if (body.contains("workflowCheck")) {
                            return new AiProviderCascadeService.AiHttpResponse(200, groqJson("{\"verdict\":\"Approved via Groq\"}"));
                        }
                        return new AiProviderCascadeService.AiHttpResponse(200, groqJson(
                                "Good point on seasonal leakage. Which ablation baseline would you run first?"
                        ));
                    }
                    return new AiProviderCascadeService.AiHttpResponse(500, "unexpected");
                },
                clock
        );

        cascadeService.updateAdminConfig(new UpdateAdminAiConfigRequest(
                true, List.of("gemini", "groq"), FAKE_AIZA_KEY, false, null, false,
                FAKE_GROQ_PRIMARY, false, null, false,
                List.of("gemini-2.5-flash"), List.of("llama-3.3-70b-versatile"), 0.4, 30
        ));

        GeminiChatModel geminiModel = new GeminiChatModel(objectMapper, llmProperties, cascadeService);
        GroqChatModel groqModel = new GroqChatModel(objectMapper, llmProperties);
        OpenAiChatModel openAiModel = new OpenAiChatModel(objectMapper, llmProperties);
        OllamaChatModel ollamaModel = new OllamaChatModel(objectMapper, llmProperties);
        ResilientChatModel resilientModel = new ResilientChatModel(
                ollamaModel, openAiModel, geminiModel, groqModel, llmProperties, cascadeService
        );
        assertEquals(
                "Good point on seasonal leakage. Which ablation baseline would you run first?",
                resilientModel.complete("You are a mentor.", "How do I test splits?")
        );

        // 1. AgenticLlmGateway routes through cascade -> returns "groq:llama-3.3-70b-versatile"
        AgenticLlmGateway gateway = new AgenticLlmGateway(
                geminiModel, openAiModel, ollamaModel, llmProperties, objectMapper, cascadeService
        );
        var gwOut = gateway.executeStructured(
                "Return JSON",
                "workflowCheck",
                node -> node.path("verdict").asText(),
                () -> "fallback"
        );
        assertEquals("Approved via Groq", gwOut.payload());
        assertEquals("groq:llama-3.3-70b-versatile", gwOut.providerUsed());

        // 2. FacultyInterviewService multi-turn reply translates [user, model, user] -> [system, user, assistant, user] on Groq!
        User learner = new User();
        ReflectionTestUtils.setField(learner, "id", 10L);
        learner.setFullName("Nusrat Jahan");
        learner.setRoles(Set.of(Role.LEARNER));

        User faculty = new User();
        ReflectionTestUtils.setField(faculty, "id", 20L);
        faculty.setFullName("Prof. Dr. Farhan Rahman");
        faculty.setRoles(Set.of(Role.FACULTY));

        FacultyMaterial paper = new FacultyMaterial();
        ReflectionTestUtils.setField(paper, "id", 201L);
        paper.setFaculty(faculty);
        paper.setTitle("Physics-Guided River-Stage Forecasting");
        paper.setMaterialType(FacultyMaterialType.PAPER);
        paper.setSummary("Combines LoRaWAN ultrasonic gauges with Muskingum-Cunge channel routing.");
        paper.setContentText("1. Introduction\nFlood telemetry.\n\n2. Methodology\nMuskingum-Cunge routing and CRPS calibration.");

        FacultyInterviewSession session = new FacultyInterviewSession();
        ReflectionTestUtils.setField(session, "id", 500L);
        session.setCandidate(learner);
        session.setFaculty(faculty);
        session.setStatus(InterviewSessionStatus.ACTIVE);
        session.setProvider("gemini");

        FacultyInterviewTurn turn0 = new FacultyInterviewTurn();
        ReflectionTestUtils.setField(turn0, "id", 1L);
        turn0.setSession(session);
        turn0.setTurnIndex(0);
        turn0.setSpeaker(InterviewSpeaker.FACULTY_AI);
        turn0.setMessage("Welcome Nusrat. Which assumption in Muskingum-Cunge routing is most vulnerable?");

        when(userService.getCurrentUser()).thenReturn(learner);
        when(userService.findCurrentUser()).thenReturn(Optional.of(learner));
        when(sessionRepository.findById(500L)).thenReturn(Optional.of(session));
        when(sessionRepository.save(any(FacultyInterviewSession.class))).thenAnswer(inv -> inv.getArgument(0));
        when(turnRepository.findBySessionOrderByTurnIndexAsc(session)).thenReturn(List.of(turn0));
        when(turnRepository.save(any(FacultyInterviewTurn.class))).thenAnswer(inv -> inv.getArgument(0));
        when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.empty());
        when(materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(faculty)).thenReturn(List.of(paper));
        when(researchProjectRepository.findByCreatedBy(faculty)).thenReturn(List.of());

        FacultyInterviewService interviewService = new FacultyInterviewService(
                sessionRepository, turnRepository, materialRepository, facultyProfileRepository,
                researchProjectRepository, gateService, userService, geminiModel,
                objectMapper, eventPublisher, cascadeService
        );

        calls.clear();
        InterviewReplyRequest replyReq = new InterviewReplyRequest();
        replyReq.setMessage("Channel cross-section stationarity fails under monsoon bank scour; I would test rolling holdouts.");
        InterviewSessionResponse vivaResp = interviewService.reply(500L, replyReq);

        assertEquals("groq", vivaResp.provider());
        assertEquals(3, vivaResp.turns().size());
        RecordedCall groqVivaCall = calls.get(calls.size() - 1);
        JsonNode sentBody = objectMapper.readTree(groqVivaCall.body());
        JsonNode sentMessages = sentBody.path("messages");
        assertEquals(4, sentMessages.size(), "Expected [system, user kickoff, assistant turn0, user reply]");
        assertEquals("system", sentMessages.get(0).path("role").asText());
        assertEquals("user", sentMessages.get(1).path("role").asText());
        assertEquals("assistant", sentMessages.get(2).path("role").asText());
        assertEquals("user", sentMessages.get(3).path("role").asText());

        // 3. PaperReviewJudgeService & ResearcherAssistService use Groq fallback seamlessly, then deterministic when disabled
        PaperReviewJudgeService judgeService = new PaperReviewJudgeService(
                materialRepository, materialReadRepository, gateService, userService,
                geminiModel, objectMapper, eventPublisher, cascadeService
        );
        when(materialRepository.findById(201L)).thenReturn(Optional.of(paper));
        when(materialReadRepository.findByMaterialAndReader(paper, learner)).thenReturn(Optional.empty());
        when(materialReadRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(gateService.checkGate(learner, faculty)).thenReturn(new GateStatusResponse(
                faculty.getId(), faculty.getFullName(), 1, 1, true, List.of()
        ));

        PaperReviewVerdictDto verdict = judgeService.verifyReview(201L, new VerifyPaperReviewRequest(
                "In Section 2, embedding differentiable Muskingum-Cunge channel routing with CRPS-calibrated "
                        + "quantile boosting prevents extrapolation error under monsoon scour across forward validation splits."
        ));
        assertTrue(verdict.verified());
        assertEquals("groq", verdict.providerUsed());
        assertEquals(88, verdict.comprehensionScore());

        ResearcherAssistService assistService = new ResearcherAssistService(
                geminiModel, new ClassicalMlSearchEngine(), userService, cascadeService
        );
        ResearcherAssistResponse assistLive = assistService.assist(new ResearcherAssistRequest(
                AssistMode.ABSTRACT_AUDIT,
                "Monsoon River Telemetry",
                "We propose a calibrated ultrasonic river gauge network tested across 24 stations.",
                "Water Resources Research",
                null
        ));
        assertEquals("groq", assistLive.provider());

        // Disable live routing in Admin AI Studio -> seamlessly engages deterministic academic toolkit!
        cascadeService.updateAdminConfig(new UpdateAdminAiConfigRequest(
                false, null, null, null, null, null, null, null, null, null, null, null, null, null
        ));
        ResearcherAssistResponse assistOffline = assistService.assist(new ResearcherAssistRequest(
                AssistMode.ABSTRACT_AUDIT,
                "Monsoon River Telemetry",
                "We propose a calibrated ultrasonic river gauge network tested across 24 stations.",
                "Water Resources Research",
                null
        ));
        assertEquals("deterministic-academic-toolkit", assistOffline.provider());
    }

    private static String geminiJson(String text) {
        return "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"" + escapeJson(text) + "\"}]}}]}";
    }

    private static String groqJson(String text) {
        return "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"" + escapeJson(text) + "\"}}]}";
    }

    private static String escapeJson(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
    }
}

package com.insightnest.admin.ai;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.insightnest.admin.ai.dto.AdminAiConfigDto;
import com.insightnest.admin.ai.dto.AdminAiProbeResponse;
import com.insightnest.admin.ai.dto.ModelHealthEntryDto;
import com.insightnest.admin.ai.dto.ProbeAttemptDto;
import com.insightnest.admin.ai.dto.UpdateAdminAiConfigRequest;
import com.insightnest.agent.llm.AbstractHttpChatModel;
import com.insightnest.agent.llm.AgentLlmProperties;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.LlmException;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Dynamic multi-provider, multi-key, multi-model AI cascade and Admin runtime configuration manager.
 *
 * <p>Supports:
 * <ul>
 *   <li>AES-256-GCM encrypted Admin runtime keys in MySQL with seamless {@code .env} fallback</li>
 *   <li>Google Gemini {@code 2.5} to {@code 3.8} Flash / Flash-Lite + {@code 2.0} Flash / Flash-Lite</li>
 *   <li>Automatic {@code AQ.} (Google Cloud / Vertex AI Express Mode) vs {@code AIza} (AI Studio) routing</li>
 *   <li>Groq free-quota OpenAI-compatible multi-key / multi-model fallback</li>
 *   <li>Per-{@code (provider, keySlot, model)} and per-{@code (provider, keySlot)} smart cooldowns</li>
 * </ul>
 */
@Service
public class AiProviderCascadeService {

    private static final Logger log = LoggerFactory.getLogger(AiProviderCascadeService.class);

    public static final List<String> AVAILABLE_GEMINI_CATALOG = List.of(
            "gemini-2.5-flash",
            "gemini-2.5-flash-lite",
            "gemini-3-flash-preview",
            "gemini-3.1-flash-lite-preview",
            "gemini-3.7-flash",
            "gemini-3.7-flash-lite",
            "gemini-3.8-flash",
            "gemini-3.8-flash-lite",
            "gemini-2.0-flash",
            "gemini-2.0-flash-lite"
    );

    public static final List<String> AVAILABLE_GROQ_CATALOG = List.of(
            "llama-3.3-70b-versatile",
            "llama-3.1-8b-instant",
            "meta-llama/llama-4-scout-17b-16e-instruct",
            "qwen/qwen3-32b",
            "gemma2-9b-it",
            "mixtral-8x7b-32768"
    );

    public static final List<String> DEFAULT_PROVIDER_ORDER = List.of(
            "gemini", "groq", "openai", "ollama"
    );

    private static final Set<String> VALID_PROVIDERS = Set.of(
            "gemini", "groq", "openai", "ollama"
    );

    public static final Duration COOLDOWN_MODEL_NOT_FOUND = Duration.ofMinutes(15);
    public static final Duration COOLDOWN_AUTH_ERROR = Duration.ofMinutes(10);
    public static final Duration COOLDOWN_RATE_OR_SERVER = Duration.ofSeconds(90);

    public static final int CASCADE_ATTEMPT_TIMEOUT_SECONDS = 12;
    public static final int PROBE_ATTEMPT_TIMEOUT_SECONDS = 6;
    public static final int MAX_PROBE_ATTEMPTS = 4;

    @FunctionalInterface
    public interface AiHttpSender {
        AiHttpResponse postJson(String url, String jsonBody, Map<String, String> headers, Duration timeout) throws Exception;
    }

    public record AiHttpResponse(int statusCode, String body) {
    }

    public record CascadeOutcome(
            String text,
            String provider,
            String model,
            String keySlot,
            String endpointMode,
            int attemptsMade
    ) {
        public String providerAndModel() {
            return provider + ":" + model;
        }
    }

    private record CooldownState(Instant until, String lastError) {
    }

    private record Candidate(String provider, String keySlot, String model, String apiKey) {
    }

    private record AttemptOutcome(
            boolean success,
            String text,
            String endpointMode,
            int statusCode,
            String detail
    ) {
        static AttemptOutcome ok(String text, String endpointMode) {
            return new AttemptOutcome(true, text, endpointMode, 200, "HTTP 200 OK");
        }

        static AttemptOutcome fail(int statusCode, String endpointMode, String detail) {
            return new AttemptOutcome(false, "", endpointMode, statusCode, detail);
        }
    }

    private record RuntimeSnapshot(
            boolean enabled,
            List<String> providerOrder,
            String geminiPrimaryKey,
            String geminiFallbackKey,
            String groqPrimaryKey,
            String groqFallbackKey,
            String openaiApiKey,
            boolean ollamaEnabled,
            List<String> geminiModels,
            List<String> groqModels,
            double temperature,
            int timeoutSeconds,
            Instant updatedAt
    ) {
    }

    private final AiRuntimeConfigRepository repository;
    private final AiSecretCipher cipher;
    private final AgentLlmProperties props;
    private final ObjectMapper mapper;
    private final ApplicationEventPublisher eventPublisher;
    private final UserService userService;
    private final AiHttpSender httpSender;
    private final Clock clock;

    private final ConcurrentHashMap<String, CooldownState> cooldowns = new ConcurrentHashMap<>();
    private final AtomicLong totalCallsSucceeded = new AtomicLong(0);
    private final AtomicLong totalFallbacksTriggered = new AtomicLong(0);
    private volatile String lastActiveProvider;
    private volatile String lastActiveModel;

    @Autowired
    public AiProviderCascadeService(
            AiRuntimeConfigRepository repository,
            AiSecretCipher cipher,
            AgentLlmProperties props,
            ObjectMapper mapper,
            ApplicationEventPublisher eventPublisher,
            UserService userService
    ) {
        this(
                repository,
                cipher,
                props,
                mapper,
                eventPublisher,
                userService,
                defaultHttpSender(),
                Clock.systemUTC()
        );
    }

    public AiProviderCascadeService(
            AiRuntimeConfigRepository repository,
            AiSecretCipher cipher,
            AgentLlmProperties props,
            ObjectMapper mapper,
            ApplicationEventPublisher eventPublisher,
            UserService userService,
            AiHttpSender httpSender,
            Clock clock
    ) {
        this.repository = repository;
        this.cipher = cipher;
        this.props = props != null ? props : new AgentLlmProperties();
        this.mapper = mapper != null ? mapper : new ObjectMapper();
        this.eventPublisher = eventPublisher;
        this.userService = userService;
        this.httpSender = httpSender != null ? httpSender : defaultHttpSender();
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    private static AiHttpSender defaultHttpSender() {
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(8))
                .build();
        return (url, jsonBody, headers, timeout) -> {
            HttpRequest.Builder builder = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(timeout)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody));
            if (headers != null) {
                headers.forEach(builder::header);
            }
            HttpResponse<String> res = client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            return new AiHttpResponse(res.statusCode(), res.body());
        };
    }

    // ── Public Readiness & Cascade Execution ──────────────────────────────────

    /**
     * True when Admin live AI routing is enabled and at least one configured provider exists.
     */
    public boolean isConfigured() {
        RuntimeSnapshot snap = resolveRuntimeSnapshot();
        return snap.enabled() && !buildCandidates(snap).isEmpty();
    }

    public boolean isGeminiConfigured() {
        RuntimeSnapshot snap = resolveRuntimeSnapshot();
        return snap.enabled() && (notBlank(snap.geminiPrimaryKey()) || notBlank(snap.geminiFallbackKey()));
    }

    public String complete(String systemPrompt, String userPrompt) {
        return executeCascade(systemPrompt, userPrompt).text();
    }

    public String completeChat(String systemPrompt, List<GeminiChatModel.ChatTurn> turns) {
        return executeCascadeChat(systemPrompt, turns).text();
    }

    public CascadeOutcome executeCascade(String systemPrompt, String userPrompt) {
        return executeCascadeChat(
                systemPrompt,
                List.of(new GeminiChatModel.ChatTurn("user", userPrompt == null ? "" : userPrompt))
        );
    }

    public CascadeOutcome executeCascadeChat(String systemPrompt, List<GeminiChatModel.ChatTurn> turns) {
        RuntimeSnapshot snap = resolveRuntimeSnapshot();
        if (!snap.enabled()) {
            throw new LlmException("Live AI routing is currently disabled in Admin AI Studio");
        }
        List<Candidate> candidates = buildCandidates(snap);
        if (candidates.isEmpty()) {
            throw new LlmException("No live LLM provider is configured (add Gemini or Groq keys in Admin AI Studio or backend/.env)");
        }

        Duration perAttemptTimeout = Duration.ofSeconds(
                Math.max(2, Math.min(CASCADE_ATTEMPT_TIMEOUT_SECONDS, snap.timeoutSeconds()))
        );

        int attempts = 0;
        int skippedCooldown = 0;
        String lastErrorDetail = "all configured models are currently on cooldown";

        for (int idx = 0; idx < candidates.size(); idx++) {
            Candidate candidate = candidates.get(idx);
            if (isCoolingDown(candidate)) {
                skippedCooldown++;
                continue;
            }
            attempts++;
            AttemptOutcome outcome = invokeCandidate(
                    candidate,
                    systemPrompt,
                    turns,
                    snap.temperature(),
                    perAttemptTimeout
            );
            if (outcome.success()) {
                recordSuccess(candidate);
                if (idx > 0 && attempts == 1 && skippedCooldown > 0) {
                    totalFallbacksTriggered.incrementAndGet();
                }
                totalCallsSucceeded.incrementAndGet();
                lastActiveProvider = candidate.provider();
                lastActiveModel = candidate.model();
                return new CascadeOutcome(
                        outcome.text(),
                        candidate.provider(),
                        candidate.model(),
                        candidate.keySlot(),
                        outcome.endpointMode(),
                        attempts
                );
            }

            recordFailure(candidate, outcome.statusCode(), outcome.detail());
            totalFallbacksTriggered.incrementAndGet();
            lastErrorDetail = candidate.provider() + "/" + candidate.keySlot() + "/" + candidate.model()
                    + " failed (" + outcome.detail() + ")";
            log.warn("AI cascade hop failed on {}/{}/{}: {}",
                    candidate.provider(), candidate.keySlot(), candidate.model(), outcome.detail());
        }

        throw new LlmException("AI provider cascade exhausted (" + attempts + " attempted, "
                + skippedCooldown + " skipped on cooldown): " + lastErrorDetail);
    }

    // ── Admin Config Read / Update / Live Probe ───────────────────────────────

    @Transactional(readOnly = true)
    public AdminAiConfigDto getAdminConfig() {
        RuntimeSnapshot snap = resolveRuntimeSnapshot();
        return toAdminDto(snap);
    }

    @Transactional
    public AdminAiConfigDto updateAdminConfig(UpdateAdminAiConfigRequest req) {
        AiRuntimeConfig row = repository != null
                ? repository.findById(AiRuntimeConfig.SINGLETON_ID).orElseGet(AiRuntimeConfig::new)
                : new AiRuntimeConfig();
        row.setId(AiRuntimeConfig.SINGLETON_ID);

        List<String> auditChanges = new ArrayList<>();

        if (req != null) {
            if (req.enabled() != null) {
                row.setEnabled(req.enabled());
                auditChanges.add("enabled=" + req.enabled());
            }

            if (req.providerOrder() != null) {
                List<String> cleanedOrder = normalizeProviderOrder(req.providerOrder());
                if (!cleanedOrder.isEmpty()) {
                    row.setProviderOrderJson(toJsonArray(cleanedOrder));
                    auditChanges.add("providerOrder=" + String.join(">", cleanedOrder));
                }
            }

            if (Boolean.TRUE.equals(req.clearGeminiPrimaryKey())) {
                row.setGeminiPrimaryKeyEnc(null);
                row.setGeminiPrimaryCleared(true);
                clearCooldownsForSlot("gemini", "primary");
                auditChanges.add("cleared geminiPrimaryKey");
            } else if (notBlank(req.geminiPrimaryKey())) {
                String trimmed = req.geminiPrimaryKey().trim();
                row.setGeminiPrimaryKeyEnc(cipher.encrypt(trimmed));
                row.setGeminiPrimaryCleared(false);
                clearCooldownsForSlot("gemini", "primary");
                auditChanges.add("updated geminiPrimaryKey(" + AiSecretCipher.maskKey(trimmed) + ")");
            }

            if (Boolean.TRUE.equals(req.clearGeminiFallbackKey())) {
                row.setGeminiFallbackKeyEnc(null);
                row.setGeminiFallbackCleared(true);
                clearCooldownsForSlot("gemini", "fallback");
                auditChanges.add("cleared geminiFallbackKey");
            } else if (notBlank(req.geminiFallbackKey())) {
                String trimmed = req.geminiFallbackKey().trim();
                row.setGeminiFallbackKeyEnc(cipher.encrypt(trimmed));
                row.setGeminiFallbackCleared(false);
                clearCooldownsForSlot("gemini", "fallback");
                auditChanges.add("updated geminiFallbackKey(" + AiSecretCipher.maskKey(trimmed) + ")");
            }

            if (Boolean.TRUE.equals(req.clearGroqPrimaryKey())) {
                row.setGroqPrimaryKeyEnc(null);
                row.setGroqPrimaryCleared(true);
                clearCooldownsForSlot("groq", "primary");
                auditChanges.add("cleared groqPrimaryKey");
            } else if (notBlank(req.groqPrimaryKey())) {
                String trimmed = req.groqPrimaryKey().trim();
                row.setGroqPrimaryKeyEnc(cipher.encrypt(trimmed));
                row.setGroqPrimaryCleared(false);
                clearCooldownsForSlot("groq", "primary");
                auditChanges.add("updated groqPrimaryKey(" + AiSecretCipher.maskKey(trimmed) + ")");
            }

            if (Boolean.TRUE.equals(req.clearGroqFallbackKey())) {
                row.setGroqFallbackKeyEnc(null);
                row.setGroqFallbackCleared(true);
                clearCooldownsForSlot("groq", "fallback");
                auditChanges.add("cleared groqFallbackKey");
            } else if (notBlank(req.groqFallbackKey())) {
                String trimmed = req.groqFallbackKey().trim();
                row.setGroqFallbackKeyEnc(cipher.encrypt(trimmed));
                row.setGroqFallbackCleared(false);
                clearCooldownsForSlot("groq", "fallback");
                auditChanges.add("updated groqFallbackKey(" + AiSecretCipher.maskKey(trimmed) + ")");
            }

            if (req.geminiModels() != null) {
                List<String> models = normalizeModelList(req.geminiModels());
                if (!models.isEmpty()) {
                    row.setGeminiModelsJson(toJsonArray(models));
                    auditChanges.add("geminiModels=" + models.size());
                }
            }

            if (req.groqModels() != null) {
                List<String> models = normalizeModelList(req.groqModels());
                if (!models.isEmpty()) {
                    row.setGroqModelsJson(toJsonArray(models));
                    auditChanges.add("groqModels=" + models.size());
                }
            }

            if (req.temperature() != null) {
                double clampedTemp = clampDouble(req.temperature(), 0.0, 2.0);
                row.setTemperature(clampedTemp);
                auditChanges.add("temperature=" + clampedTemp);
            }

            if (req.timeoutSeconds() != null) {
                int clampedTimeout = clampInt(req.timeoutSeconds(), 3, 120);
                row.setTimeoutSeconds(clampedTimeout);
                auditChanges.add("timeoutSeconds=" + clampedTimeout);
            }
        }

        row.setUpdatedAt(clock.instant());
        if (repository != null) {
            repository.save(row);
        }

        publishAudit("AI_CONFIG_UPDATED", auditChanges.isEmpty() ? "no-op save" : String.join(", ", auditChanges));

        return toAdminDto(resolveRuntimeSnapshot(Optional.of(row)));
    }

    @Transactional(readOnly = true)
    public AdminAiProbeResponse probeLiveCascade() {
        long overallStartNanos = System.nanoTime();
        RuntimeSnapshot snap = resolveRuntimeSnapshot();
        List<ProbeAttemptDto> attempts = new ArrayList<>();

        if (!snap.enabled()) {
            long elapsedMs = nanosToMs(System.nanoTime() - overallStartNanos);
            return new AdminAiProbeResponse(
                    false,
                    "deterministic-local-fallback",
                    "grounded-academic-synthesis",
                    elapsedMs,
                    "Live AI routing is disabled in Admin Studio; InsightNest deterministic academic synthesis is active.",
                    attempts
            );
        }

        List<Candidate> candidates = buildCandidates(snap);
        if (candidates.isEmpty()) {
            long elapsedMs = nanosToMs(System.nanoTime() - overallStartNanos);
            return new AdminAiProbeResponse(
                    false,
                    "deterministic-local-fallback",
                    "grounded-academic-synthesis",
                    elapsedMs,
                    "No API keys configured yet; InsightNest deterministic academic synthesis is active.",
                    attempts
            );
        }

        String probeSystem = "You are InsightNest's academic AI readiness probe. Reply in one concise plain-text sentence (under 18 words) confirming model readiness without markdown.";
        List<GeminiChatModel.ChatTurn> probeTurns = List.of(
                new GeminiChatModel.ChatTurn("user", "Confirm live scholarly model readiness for InsightNest.")
        );
        Duration probeTimeout = Duration.ofSeconds(PROBE_ATTEMPT_TIMEOUT_SECONDS);

        for (Candidate candidate : candidates) {
            if (attempts.size() >= MAX_PROBE_ATTEMPTS) {
                break;
            }
            if (isCoolingDown(candidate)) {
                continue;
            }

            long attemptStart = System.nanoTime();
            AttemptOutcome outcome = invokeCandidate(
                    candidate,
                    probeSystem,
                    probeTurns,
                    snap.temperature(),
                    probeTimeout
            );
            long attemptMs = nanosToMs(System.nanoTime() - attemptStart);

            attempts.add(new ProbeAttemptDto(
                    candidate.provider(),
                    candidate.keySlot(),
                    candidate.model(),
                    outcome.endpointMode(),
                    outcome.success(),
                    attemptMs,
                    outcome.detail()
            ));

            if (outcome.success()) {
                recordSuccess(candidate);
                totalCallsSucceeded.incrementAndGet();
                lastActiveProvider = candidate.provider();
                lastActiveModel = candidate.model();
                long totalMs = nanosToMs(System.nanoTime() - overallStartNanos);
                return new AdminAiProbeResponse(
                        true,
                        candidate.provider(),
                        candidate.model(),
                        totalMs,
                        outcome.text(),
                        attempts
                );
            }

            recordFailure(candidate, outcome.statusCode(), outcome.detail());
            totalFallbacksTriggered.incrementAndGet();
        }

        long totalMs = nanosToMs(System.nanoTime() - overallStartNanos);
        return new AdminAiProbeResponse(
                false,
                "deterministic-local-fallback",
                "grounded-academic-synthesis",
                totalMs,
                "Live provider probe attempts did not succeed; InsightNest deterministic academic synthesis remains active.",
                attempts
        );
    }

    // ── Provider HTTP Invocation ──────────────────────────────────────────────

    private AttemptOutcome invokeCandidate(
            Candidate c,
            String systemPrompt,
            List<GeminiChatModel.ChatTurn> turns,
            double temperature,
            Duration timeout
    ) {
        return switch (c.provider()) {
            case "gemini" -> invokeGemini(c, systemPrompt, turns, temperature, timeout);
            case "groq" -> invokeOpenAiCompatible(
                    c,
                    props.getGroq().normalizedBaseUrl(),
                    "groq-openai",
                    systemPrompt,
                    turns,
                    temperature,
                    timeout
            );
            case "openai" -> invokeOpenAiCompatible(
                    c,
                    props.getOpenai().normalizedBaseUrl(),
                    "openai",
                    systemPrompt,
                    turns,
                    temperature,
                    timeout
            );
            case "ollama" -> invokeOllama(c, systemPrompt, turns, temperature, timeout);
            default -> AttemptOutcome.fail(400, "unknown", "Unsupported provider: " + c.provider());
        };
    }

    private AttemptOutcome invokeGemini(
            Candidate c,
            String systemPrompt,
            List<GeminiChatModel.ChatTurn> turns,
            double temperature,
            Duration timeout
    ) {
        String key = c.apiKey() == null ? "" : c.apiKey().trim();
        if (key.isEmpty()) {
            return AttemptOutcome.fail(401, "none", "Gemini API key is blank");
        }

        String jsonPayload;
        try {
            jsonPayload = mapper.writeValueAsString(buildGeminiBody(systemPrompt, turns, temperature));
        } catch (Exception ex) {
            return AttemptOutcome.fail(400, "serialize", "Failed to serialize Gemini payload: " + ex.getMessage());
        }

        boolean isAqExpressKey = key.startsWith("AQ.");

        if (isAqExpressKey) {
            String encodedKey = URLEncoder.encode(key, StandardCharsets.UTF_8);
            String vertexUrl = props.getGemini().normalizedVertexExpressBaseUrl()
                    + "/models/" + c.model() + ":generateContent?key=" + encodedKey;
            try {
                AiHttpResponse vertexResp = httpSender.postJson(vertexUrl, jsonPayload, Map.of(), timeout);
                int vStatus = vertexResp.statusCode();
                if (vStatus / 100 == 2) {
                    String parsed = extractGeminiText(vertexResp.body());
                    return AttemptOutcome.ok(parsed, "vertex-express");
                }
                if (vStatus >= 400 && vStatus < 500) {
                    // Fallback to Google AI Studio generativelanguage endpoint with x-goog-api-key
                    String studioUrl = props.getGemini().normalizedBaseUrl()
                            + "/models/" + c.model() + ":generateContent";
                    AiHttpResponse studioResp = httpSender.postJson(
                            studioUrl,
                            jsonPayload,
                            Map.of("x-goog-api-key", key),
                            timeout
                    );
                    int sStatus = studioResp.statusCode();
                    if (sStatus / 100 == 2) {
                        String parsed = extractGeminiText(studioResp.body());
                        return AttemptOutcome.ok(parsed, "generativelanguage-fallback");
                    }
                    int effectiveStatus = resolveAqEffectiveFailureStatus(vStatus, sStatus);
                    String detail = "Vertex Express HTTP " + vStatus
                            + " (" + summarizeErrorBody(vertexResp.body()) + "); Studio fallback HTTP " + sStatus;
                    return AttemptOutcome.fail(effectiveStatus, "vertex-express -> generativelanguage", detail);
                }
                return AttemptOutcome.fail(
                        vStatus,
                        "vertex-express",
                        "Vertex Express HTTP " + vStatus + ": " + summarizeErrorBody(vertexResp.body())
                );
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                return AttemptOutcome.fail(503, "vertex-express", "Gemini Vertex Express call interrupted");
            } catch (Exception ex) {
                return AttemptOutcome.fail(503, "vertex-express", "Gemini transport error: " + ex.getMessage());
            }
        }

        // Standard AIza... or Studio key -> direct generativelanguage.googleapis.com/v1beta
        String studioUrl = props.getGemini().normalizedBaseUrl() + "/models/" + c.model() + ":generateContent";
        try {
            AiHttpResponse resp = httpSender.postJson(
                    studioUrl,
                    jsonPayload,
                    Map.of("x-goog-api-key", key),
                    timeout
            );
            int status = resp.statusCode();
            if (status / 100 == 2) {
                String parsed = extractGeminiText(resp.body());
                return AttemptOutcome.ok(parsed, "generativelanguage");
            }
            int effectiveStatus = (status == 400 && resp.body() != null && resp.body().contains("API_KEY_INVALID"))
                    ? 401
                    : status;
            return AttemptOutcome.fail(
                    effectiveStatus,
                    "generativelanguage",
                    "Gemini HTTP " + status + ": " + summarizeErrorBody(resp.body())
            );
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            return AttemptOutcome.fail(503, "generativelanguage", "Gemini call interrupted");
        } catch (Exception ex) {
            return AttemptOutcome.fail(503, "generativelanguage", "Gemini transport error: " + ex.getMessage());
        }
    }

    private static int resolveAqEffectiveFailureStatus(int vertexStatus, int studioStatus) {
        if (vertexStatus == 404) {
            return 404;
        }
        if (vertexStatus == 429 || studioStatus == 429) {
            return 429;
        }
        if ((vertexStatus == 401 || vertexStatus == 403)
                && (studioStatus == 400 || studioStatus == 401 || studioStatus == 403)) {
            return vertexStatus;
        }
        return vertexStatus;
    }

    private AttemptOutcome invokeOpenAiCompatible(
            Candidate c,
            String normalizedBaseUrl,
            String endpointMode,
            String systemPrompt,
            List<GeminiChatModel.ChatTurn> turns,
            double temperature,
            Duration timeout
    ) {
        String key = c.apiKey() == null ? "" : c.apiKey().trim();
        if (key.isEmpty()) {
            return AttemptOutcome.fail(401, endpointMode, c.provider() + " API key is blank");
        }

        ObjectNode body = mapper.createObjectNode();
        body.put("model", c.model());
        body.put("temperature", temperature);
        ArrayNode messages = body.putArray("messages");
        if (notBlank(systemPrompt)) {
            ObjectNode sys = messages.addObject();
            sys.put("role", "system");
            sys.put("content", systemPrompt);
        }
        for (GeminiChatModel.ChatTurn turn : turns) {
            if (turn == null || !notBlank(turn.text())) {
                continue;
            }
            ObjectNode msg = messages.addObject();
            String oaRole = ("model".equalsIgnoreCase(turn.role()) || "assistant".equalsIgnoreCase(turn.role()))
                    ? "assistant"
                    : "user";
            msg.put("role", oaRole);
            msg.put("content", turn.text());
        }

        String url = normalizedBaseUrl.endsWith("/chat/completions")
                ? normalizedBaseUrl
                : normalizedBaseUrl + "/chat/completions";

        try {
            String jsonPayload = mapper.writeValueAsString(body);
            AiHttpResponse resp = httpSender.postJson(
                    url,
                    jsonPayload,
                    Map.of("Authorization", "Bearer " + key),
                    timeout
            );
            int status = resp.statusCode();
            if (status / 100 == 2) {
                JsonNode root = mapper.readTree(resp.body());
                JsonNode choices = root.path("choices");
                if (!choices.isArray() || choices.isEmpty()) {
                    return AttemptOutcome.fail(502, endpointMode, c.provider() + " returned empty choices array");
                }
                String rawText = choices.get(0).path("message").path("content").asText("");
                String clean = AbstractHttpChatModel.sanitizeOutput(rawText);
                if (clean.isBlank()) {
                    return AttemptOutcome.fail(502, endpointMode, c.provider() + " returned blank completion");
                }
                return AttemptOutcome.ok(clean, endpointMode);
            }
            return AttemptOutcome.fail(
                    status,
                    endpointMode,
                    c.provider() + " HTTP " + status + ": " + summarizeErrorBody(resp.body())
            );
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            return AttemptOutcome.fail(503, endpointMode, c.provider() + " call interrupted");
        } catch (Exception ex) {
            return AttemptOutcome.fail(503, endpointMode, c.provider() + " transport error: " + ex.getMessage());
        }
    }

    private AttemptOutcome invokeOllama(
            Candidate c,
            String systemPrompt,
            List<GeminiChatModel.ChatTurn> turns,
            double temperature,
            Duration timeout
    ) {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", c.model());
        body.put("stream", false);
        body.put("think", false);

        ArrayNode messages = body.putArray("messages");
        if (notBlank(systemPrompt)) {
            ObjectNode sys = messages.addObject();
            sys.put("role", "system");
            sys.put("content", systemPrompt);
        }
        for (GeminiChatModel.ChatTurn turn : turns) {
            if (turn == null || !notBlank(turn.text())) {
                continue;
            }
            ObjectNode msg = messages.addObject();
            String role = ("model".equalsIgnoreCase(turn.role()) || "assistant".equalsIgnoreCase(turn.role()))
                    ? "assistant"
                    : "user";
            msg.put("role", role);
            msg.put("content", turn.text());
        }
        body.putObject("options").put("temperature", temperature);

        String url = props.getOllama().normalizedBaseUrl() + "/api/chat";
        try {
            String jsonPayload = mapper.writeValueAsString(body);
            AiHttpResponse resp = httpSender.postJson(url, jsonPayload, Map.of(), timeout);
            int status = resp.statusCode();
            if (status / 100 == 2) {
                JsonNode root = mapper.readTree(resp.body());
                String clean = AbstractHttpChatModel.sanitizeOutput(root.path("message").path("content").asText(""));
                if (clean.isBlank()) {
                    return AttemptOutcome.fail(502, "ollama", "ollama returned blank completion");
                }
                return AttemptOutcome.ok(clean, "ollama");
            }
            return AttemptOutcome.fail(status, "ollama", "ollama HTTP " + status + ": " + summarizeErrorBody(resp.body()));
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            return AttemptOutcome.fail(503, "ollama", "ollama call interrupted");
        } catch (Exception ex) {
            return AttemptOutcome.fail(503, "ollama", "ollama transport error: " + ex.getMessage());
        }
    }

    private ObjectNode buildGeminiBody(
            String systemPrompt,
            List<GeminiChatModel.ChatTurn> turns,
            double temperature
    ) {
        ObjectNode body = mapper.createObjectNode();
        if (notBlank(systemPrompt)) {
            ObjectNode sysInstruction = body.putObject("systemInstruction");
            sysInstruction.putArray("parts").addObject().put("text", systemPrompt);
        }
        ArrayNode contents = body.putArray("contents");
        for (GeminiChatModel.ChatTurn turn : turns) {
            if (turn == null || !notBlank(turn.text())) {
                continue;
            }
            ObjectNode item = contents.addObject();
            item.put("role", "model".equalsIgnoreCase(turn.role()) ? "model" : "user");
            item.putArray("parts").addObject().put("text", turn.text());
        }
        body.putObject("generationConfig").put("temperature", temperature);
        return body;
    }

    private String extractGeminiText(String rawBody) throws Exception {
        JsonNode root = mapper.readTree(rawBody);
        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            throw new LlmException("gemini returned no candidates");
        }
        StringBuilder sb = new StringBuilder();
        for (JsonNode part : candidates.get(0).path("content").path("parts")) {
            sb.append(part.path("text").asText(""));
        }
        String clean = AbstractHttpChatModel.sanitizeOutput(sb.toString());
        if (clean.isBlank()) {
            throw new LlmException("gemini returned an empty completion");
        }
        return clean;
    }

    // ── Cooldown Tracking ─────────────────────────────────────────────────────

    private static String modelCooldownKey(String provider, String keySlot, String model) {
        return provider + "|" + keySlot + "|" + model;
    }

    private static String slotCooldownKey(String provider, String keySlot) {
        return provider + "|" + keySlot + "|*";
    }

    private boolean isCoolingDown(Candidate c) {
        Instant now = clock.instant();
        CooldownState slotState = cooldowns.get(slotCooldownKey(c.provider(), c.keySlot()));
        if (slotState != null && now.isBefore(slotState.until())) {
            return true;
        }
        CooldownState modelState = cooldowns.get(modelCooldownKey(c.provider(), c.keySlot(), c.model()));
        return modelState != null && now.isBefore(modelState.until());
    }

    private void recordFailure(Candidate c, int statusCode, String errorDetail) {
        Instant now = clock.instant();
        if (statusCode == 404) {
            cooldowns.put(
                    modelCooldownKey(c.provider(), c.keySlot(), c.model()),
                    new CooldownState(now.plus(COOLDOWN_MODEL_NOT_FOUND), errorDetail)
            );
        } else if (statusCode == 401 || statusCode == 403) {
            cooldowns.put(
                    slotCooldownKey(c.provider(), c.keySlot()),
                    new CooldownState(now.plus(COOLDOWN_AUTH_ERROR), errorDetail)
            );
        } else {
            cooldowns.put(
                    modelCooldownKey(c.provider(), c.keySlot(), c.model()),
                    new CooldownState(now.plus(COOLDOWN_RATE_OR_SERVER), errorDetail)
            );
        }
    }

    private void recordSuccess(Candidate c) {
        cooldowns.remove(modelCooldownKey(c.provider(), c.keySlot(), c.model()));
    }

    public void clearCooldownsForSlot(String provider, String keySlot) {
        String prefix = provider + "|" + keySlot + "|";
        cooldowns.keySet().removeIf(k -> k.startsWith(prefix));
    }

    public void resetAllCooldowns() {
        cooldowns.clear();
    }

    // ── Snapshot & DTO Construction ───────────────────────────────────────────

    private RuntimeSnapshot resolveRuntimeSnapshot() {
        Optional<AiRuntimeConfig> rowOpt = repository != null
                ? repository.findById(AiRuntimeConfig.SINGLETON_ID)
                : Optional.empty();
        return resolveRuntimeSnapshot(rowOpt);
    }

    private RuntimeSnapshot resolveRuntimeSnapshot(Optional<AiRuntimeConfig> rowOpt) {
        AiRuntimeConfig row = rowOpt.orElse(null);

        boolean enabled = row == null || row.isEnabled();

        String geminiPrimary = resolveEffectiveKey(
                row != null ? row.getGeminiPrimaryKeyEnc() : null,
                row != null && row.isGeminiPrimaryCleared(),
                props.getGemini().getApiKey()
        );
        String geminiFallback = resolveEffectiveKey(
                row != null ? row.getGeminiFallbackKeyEnc() : null,
                row != null && row.isGeminiFallbackCleared(),
                props.getGemini().getFallbackApiKey()
        );
        String groqPrimary = resolveEffectiveKey(
                row != null ? row.getGroqPrimaryKeyEnc() : null,
                row != null && row.isGroqPrimaryCleared(),
                props.getGroq().getApiKey()
        );
        String groqFallback = resolveEffectiveKey(
                row != null ? row.getGroqFallbackKeyEnc() : null,
                row != null && row.isGroqFallbackCleared(),
                props.getGroq().getFallbackApiKey()
        );

        String openaiKey = notBlank(props.getOpenai().getApiKey()) ? props.getOpenai().getApiKey().trim() : null;
        boolean ollamaEnabled = props.getLlm().isEnabled()
                && notBlank(props.getOllama().getBaseUrl())
                && notBlank(props.getOllama().getModel());

        List<String> providerOrder;
        if (row != null && notBlank(row.getProviderOrderJson())) {
            List<String> parsed = normalizeProviderOrder(parseJsonStringList(row.getProviderOrderJson()));
            providerOrder = parsed.isEmpty() ? DEFAULT_PROVIDER_ORDER : parsed;
        } else if (notBlank(props.getLlm().getProviders())) {
            List<String> fromProps = new ArrayList<>();
            for (String p : props.getLlm().getProviders().split(",")) {
                fromProps.add(p);
            }
            List<String> normalized = normalizeProviderOrder(fromProps);
            providerOrder = normalized.isEmpty() ? DEFAULT_PROVIDER_ORDER : normalized;
        } else {
            providerOrder = DEFAULT_PROVIDER_ORDER;
        }

        List<String> geminiModels;
        if (row != null && notBlank(row.getGeminiModelsJson())) {
            List<String> parsed = normalizeModelList(parseJsonStringList(row.getGeminiModelsJson()));
            geminiModels = parsed.isEmpty() ? AVAILABLE_GEMINI_CATALOG : parsed;
        } else {
            geminiModels = defaultModelsWithEnvHead(AVAILABLE_GEMINI_CATALOG, props.getGemini().getModel(), "gemini-2.5-flash");
        }

        List<String> groqModels;
        if (row != null && notBlank(row.getGroqModelsJson())) {
            List<String> parsed = normalizeModelList(parseJsonStringList(row.getGroqModelsJson()));
            groqModels = parsed.isEmpty() ? AVAILABLE_GROQ_CATALOG : parsed;
        } else {
            groqModels = defaultModelsWithEnvHead(AVAILABLE_GROQ_CATALOG, props.getGroq().getModel(), "llama-3.3-70b-versatile");
        }

        double temperature = row != null && row.getTemperature() != null
                ? clampDouble(row.getTemperature(), 0.0, 2.0)
                : props.getLlm().getTemperature();

        int timeoutSeconds = row != null && row.getTimeoutSeconds() != null
                ? clampInt(row.getTimeoutSeconds(), 3, 120)
                : Math.max(3, props.getLlm().getTimeoutSeconds());

        Instant updatedAt = row != null ? row.getUpdatedAt() : null;

        return new RuntimeSnapshot(
                enabled,
                providerOrder,
                geminiPrimary,
                geminiFallback,
                groqPrimary,
                groqFallback,
                openaiKey,
                ollamaEnabled,
                geminiModels,
                groqModels,
                temperature,
                timeoutSeconds,
                updatedAt
        );
    }

    private String resolveEffectiveKey(String encryptedDbKey, boolean explicitlyCleared, String envKey) {
        if (explicitlyCleared) {
            return null;
        }
        if (notBlank(encryptedDbKey)) {
            String decrypted = cipher.decrypt(encryptedDbKey);
            if (notBlank(decrypted)) {
                return decrypted.trim();
            }
        }
        return notBlank(envKey) ? envKey.trim() : null;
    }

    private List<Candidate> buildCandidates(RuntimeSnapshot snap) {
        List<Candidate> out = new ArrayList<>();
        for (String provider : snap.providerOrder()) {
            switch (provider) {
                case "gemini" -> {
                    if (notBlank(snap.geminiPrimaryKey())) {
                        for (String m : snap.geminiModels()) {
                            out.add(new Candidate("gemini", "primary", m, snap.geminiPrimaryKey()));
                        }
                    }
                    if (notBlank(snap.geminiFallbackKey())) {
                        for (String m : snap.geminiModels()) {
                            out.add(new Candidate("gemini", "fallback", m, snap.geminiFallbackKey()));
                        }
                    }
                }
                case "groq" -> {
                    if (notBlank(snap.groqPrimaryKey())) {
                        for (String m : snap.groqModels()) {
                            out.add(new Candidate("groq", "primary", m, snap.groqPrimaryKey()));
                        }
                    }
                    if (notBlank(snap.groqFallbackKey())) {
                        for (String m : snap.groqModels()) {
                            out.add(new Candidate("groq", "fallback", m, snap.groqFallbackKey()));
                        }
                    }
                }
                case "openai" -> {
                    if (notBlank(snap.openaiApiKey())) {
                        String model = notBlank(props.getOpenai().getModel())
                                ? props.getOpenai().getModel().trim()
                                : "gpt-4o-mini";
                        out.add(new Candidate("openai", "primary", model, snap.openaiApiKey()));
                    }
                }
                case "ollama" -> {
                    if (snap.ollamaEnabled()) {
                        out.add(new Candidate("ollama", "local", props.getOllama().getModel().trim(), ""));
                    }
                }
                default -> {
                    // ignore unknown token
                }
            }
        }
        return out;
    }

    private AdminAiConfigDto toAdminDto(RuntimeSnapshot snap) {
        List<ModelHealthEntryDto> health = buildModelHealthEntries(snap);

        return new AdminAiConfigDto(
                snap.enabled(),
                snap.providerOrder(),
                AiSecretCipher.maskKey(snap.geminiPrimaryKey()),
                notBlank(snap.geminiPrimaryKey()),
                AiSecretCipher.maskKey(snap.geminiFallbackKey()),
                notBlank(snap.geminiFallbackKey()),
                AiSecretCipher.maskKey(snap.groqPrimaryKey()),
                notBlank(snap.groqPrimaryKey()),
                AiSecretCipher.maskKey(snap.groqFallbackKey()),
                notBlank(snap.groqFallbackKey()),
                snap.geminiModels(),
                AVAILABLE_GEMINI_CATALOG,
                snap.groqModels(),
                AVAILABLE_GROQ_CATALOG,
                snap.temperature(),
                snap.timeoutSeconds(),
                totalCallsSucceeded.get(),
                totalFallbacksTriggered.get(),
                lastActiveProvider,
                lastActiveModel,
                health,
                snap.updatedAt() != null ? snap.updatedAt().toString() : null
        );
    }

    private List<ModelHealthEntryDto> buildModelHealthEntries(RuntimeSnapshot snap) {
        Instant now = clock.instant();
        List<Candidate> candidates = buildCandidates(snap);
        List<ModelHealthEntryDto> entries = new ArrayList<>();

        for (Candidate c : candidates) {
            CooldownState slotState = cooldowns.get(slotCooldownKey(c.provider(), c.keySlot()));
            CooldownState modelState = cooldowns.get(modelCooldownKey(c.provider(), c.keySlot(), c.model()));

            CooldownState chosen = null;
            if (slotState != null && modelState != null) {
                chosen = slotState.until().isAfter(modelState.until()) ? slotState : modelState;
            } else if (slotState != null) {
                chosen = slotState;
            } else if (modelState != null) {
                chosen = modelState;
            }

            boolean cooling = chosen != null && now.isBefore(chosen.until());
            long remainingSec = cooling ? Math.max(1L, Duration.between(now, chosen.until()).getSeconds()) : 0L;
            String lastErr = chosen != null ? chosen.lastError() : null;

            entries.add(new ModelHealthEntryDto(
                    c.provider(),
                    c.model(),
                    c.keySlot(),
                    cooling,
                    remainingSec,
                    lastErr
            ));
        }
        return entries;
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private void publishAudit(String action, String details) {
        if (eventPublisher == null) {
            return;
        }
        User actor = null;
        if (userService != null) {
            try {
                actor = userService.findCurrentUser().orElse(null);
            } catch (Exception ignored) {
                actor = null;
            }
        }
        eventPublisher.publishEvent(new AuditEvent(
                actor,
                action,
                "AiRuntimeConfig",
                AiRuntimeConfig.SINGLETON_ID,
                details
        ));
    }

    private static List<String> defaultModelsWithEnvHead(List<String> catalog, String envModel, String defaultHead) {
        if (!notBlank(envModel) || envModel.trim().equals(defaultHead) || envModel.trim().equals("gemini-2.0-flash")) {
            return catalog;
        }
        String custom = envModel.trim();
        Set<String> ordered = new LinkedHashSet<>();
        ordered.add(custom);
        ordered.addAll(catalog);
        return List.copyOf(ordered);
    }

    private static List<String> normalizeProviderOrder(List<String> raw) {
        if (raw == null) {
            return List.of();
        }
        Set<String> ordered = new LinkedHashSet<>();
        for (String item : raw) {
            if (item == null) continue;
            String clean = item.trim().toLowerCase(Locale.ROOT);
            if (VALID_PROVIDERS.contains(clean)) {
                ordered.add(clean);
            }
        }
        return List.copyOf(ordered);
    }

    private static List<String> normalizeModelList(List<String> raw) {
        if (raw == null) {
            return List.of();
        }
        Set<String> ordered = new LinkedHashSet<>();
        for (String item : raw) {
            if (item == null) continue;
            String clean = item.trim();
            if (!clean.isEmpty() && clean.length() <= 120) {
                ordered.add(clean);
            }
        }
        return List.copyOf(ordered);
    }

    private String toJsonArray(List<String> list) {
        try {
            return mapper.writeValueAsString(list);
        } catch (Exception ex) {
            return "[]";
        }
    }

    private List<String> parseJsonStringList(String json) {
        if (!notBlank(json)) {
            return List.of();
        }
        try {
            return mapper.readValue(json, new TypeReference<List<String>>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }

    private static String summarizeErrorBody(String body) {
        if (body == null || body.isBlank()) {
            return "empty response body";
        }
        String compact = body.replaceAll("\\s+", " ").trim();
        return compact.length() <= 180 ? compact : compact.substring(0, 180) + "...";
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private static double clampDouble(double v, double min, double max) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return 0.4;
        return Math.max(min, Math.min(max, v));
    }

    private static int clampInt(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }

    private static long nanosToMs(long nanos) {
        return Math.max(0L, nanos / 1_000_000L);
    }
}

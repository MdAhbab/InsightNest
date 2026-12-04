package com.insightnest.aiworkflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.admin.ai.AiProviderCascadeService;
import com.insightnest.agent.llm.AgentLlmProperties;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.agent.llm.OllamaChatModel;
import com.insightnest.agent.llm.OpenAiChatModel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.function.Function;
import java.util.function.Supplier;

/**
 * Multi-provider LLM gateway for InsightNest's API-call-backed Agentic Workflows.
 *
 * <p>Routes through {@link AiProviderCascadeService} (Admin encrypted keys + Gemini 2.5–3.8
 * Flash/Flash-Lite + {@code AQ.}/{@code AIza} auto-detection + Groq free-quota + OpenAI + Ollama)
 * whenever available, and seamlessly falls back to deterministic context-grounded synthesis on
 * unconfigured keys, cooldowns, HTTP errors, or malformed JSON.
 */
@Component
public class AgenticLlmGateway {

    private static final Logger log = LoggerFactory.getLogger(AgenticLlmGateway.class);

    public static final String FALLBACK_PROVIDER = "grounded-multi-step-synthesis";

    public record GatewayOutcome<T>(T payload, String providerUsed) {
    }

    private final GeminiChatModel geminiChatModel;
    private final OpenAiChatModel openAiChatModel;
    private final OllamaChatModel ollamaChatModel;
    private final AgentLlmProperties llmProperties;
    private final ObjectMapper objectMapper;
    private final AiProviderCascadeService cascadeService;

    public AgenticLlmGateway(
            GeminiChatModel geminiChatModel,
            OpenAiChatModel openAiChatModel,
            OllamaChatModel ollamaChatModel,
            AgentLlmProperties llmProperties,
            ObjectMapper objectMapper
    ) {
        this(geminiChatModel, openAiChatModel, ollamaChatModel, llmProperties, objectMapper, null);
    }

    @Autowired
    public AgenticLlmGateway(
            GeminiChatModel geminiChatModel,
            OpenAiChatModel openAiChatModel,
            OllamaChatModel ollamaChatModel,
            AgentLlmProperties llmProperties,
            ObjectMapper objectMapper,
            AiProviderCascadeService cascadeService
    ) {
        this.geminiChatModel = geminiChatModel;
        this.openAiChatModel = openAiChatModel;
        this.ollamaChatModel = ollamaChatModel;
        this.llmProperties = llmProperties != null ? llmProperties : new AgentLlmProperties();
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.cascadeService = cascadeService;
    }

    public <T> GatewayOutcome<T> executeStructured(
            String systemPrompt,
            String userPrompt,
            Function<JsonNode, T> jsonMapper,
            Supplier<T> groundedFallback
    ) {
        Optional<RawCompletion> completionOpt = tryLiveProviders(systemPrompt, userPrompt);
        if (completionOpt.isPresent()) {
            RawCompletion rc = completionOpt.get();
            try {
                JsonNode root = parseJsonObject(rc.rawText());
                if (root != null && root.isObject()) {
                    T mapped = jsonMapper.apply(root);
                    if (mapped != null) {
                        return new GatewayOutcome<>(mapped, rc.providerLabel());
                    }
                }
            } catch (Exception ex) {
                log.warn("Structured JSON parse failed on provider '{}', engaging grounded synthesis fallback: {}",
                        rc.providerLabel(), ex.getMessage());
            }
        }
        return new GatewayOutcome<>(groundedFallback.get(), FALLBACK_PROVIDER);
    }

    private record RawCompletion(String rawText, String providerLabel) {
    }

    private Optional<RawCompletion> tryLiveProviders(String systemPrompt, String userPrompt) {
        if (cascadeService != null) {
            if (!cascadeService.isConfigured()) {
                return Optional.empty();
            }
            try {
                AiProviderCascadeService.CascadeOutcome outcome = cascadeService.executeCascade(systemPrompt, userPrompt);
                if (outcome != null && outcome.text() != null && !outcome.text().isBlank()) {
                    return Optional.of(new RawCompletion(outcome.text(), outcome.providerAndModel()));
                }
            } catch (Exception ex) {
                log.warn("Cascade workflow call failed, engaging grounded synthesis fallback: {}", ex.getMessage());
            }
            return Optional.empty();
        }

        // Legacy unit-test fallback path when constructed without AiProviderCascadeService
        if (geminiChatModel != null && geminiChatModel.isConfigured()) {
            try {
                String out = geminiChatModel.complete(systemPrompt, userPrompt);
                if (out != null && !out.isBlank()) {
                    String modelName = llmProperties.getGemini().getModel();
                    return Optional.of(new RawCompletion(out, "gemini:" + (modelName != null ? modelName : "gemini-2.5-flash")));
                }
            } catch (Exception ex) {
                log.warn("Gemini workflow call failed, trying next provider: {}", ex.getMessage());
            }
        }

        if (openAiChatModel != null && openAiChatModel.isConfigured()) {
            try {
                String out = openAiChatModel.complete(systemPrompt, userPrompt);
                if (out != null && !out.isBlank()) {
                    String modelName = llmProperties.getOpenai().getModel();
                    return Optional.of(new RawCompletion(out, "openai:" + (modelName != null ? modelName : "gpt-4o-mini")));
                }
            } catch (Exception ex) {
                log.warn("OpenAI workflow call failed, trying next provider: {}", ex.getMessage());
            }
        }

        if (ollamaChatModel != null && llmProperties.getLlm().isEnabled() && ollamaChatModel.isConfigured()) {
            try {
                String out = ollamaChatModel.complete(systemPrompt, userPrompt);
                if (out != null && !out.isBlank()) {
                    String modelName = llmProperties.getOllama().getModel();
                    return Optional.of(new RawCompletion(out, "ollama:" + (modelName != null ? modelName : "gemma4:e4b")));
                }
            } catch (Exception ex) {
                log.warn("Ollama workflow call failed, engaging grounded synthesis fallback: {}", ex.getMessage());
            }
        }

        return Optional.empty();
    }

    JsonNode parseJsonObject(String raw) throws Exception {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
            trimmed = trimmed.trim();
        }
        int firstBrace = trimmed.indexOf('{');
        int lastBrace = trimmed.lastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            trimmed = trimmed.substring(firstBrace, lastBrace + 1);
        }
        return objectMapper.readTree(trimmed);
    }
}

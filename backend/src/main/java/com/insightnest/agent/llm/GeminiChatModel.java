package com.insightnest.agent.llm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.insightnest.admin.ai.AiProviderCascadeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/**
 * Google Gemini provider supporting both single-turn {@link #complete(String, String)}
 * and multi-turn {@link #completeChat(String, List)} conversations.
 *
 * <p>When wired with {@link AiProviderCascadeService} in Spring runtime, automatically
 * leverages Admin runtime encrypted keys, {@code AQ.} Vertex AI Express Mode vs {@code AIza}
 * AI Studio auto-detection, Gemini 2.5–3.8 Flash/Flash-Lite model rotation, and Groq fallback.
 * Preserves the 2-argument constructor for standalone unit tests.
 */
@Component
public class GeminiChatModel extends AbstractHttpChatModel {

    /** Multi-turn message; {@code role} must be {@code "user"} or {@code "model"}. */
    public record ChatTurn(String role, String text) {}

    private final AiProviderCascadeService cascadeService;

    public GeminiChatModel(ObjectMapper mapper, AgentLlmProperties props) {
        this(mapper, props, null);
    }

    @Autowired
    public GeminiChatModel(
            ObjectMapper mapper,
            AgentLlmProperties props,
            AiProviderCascadeService cascadeService
    ) {
        super(mapper, props);
        this.cascadeService = cascadeService;
    }

    @Override
    public String providerName() {
        return "gemini";
    }

    @Override
    public boolean isConfigured() {
        if (cascadeService != null) {
            return cascadeService.isConfigured();
        }
        AgentLlmProperties.Provider c = props.getGemini();
        return notBlank(c.getApiKey()) || notBlank(c.getFallbackApiKey());
    }

    @Override
    public String complete(String systemPrompt, String userPrompt) {
        return completeChat(systemPrompt, List.of(new ChatTurn("user", userPrompt)));
    }

    public String completeChat(String systemPrompt, List<ChatTurn> turns) {
        if (cascadeService != null) {
            return cascadeService.completeChat(systemPrompt, turns);
        }

        AgentLlmProperties.Provider c = props.getGemini();
        String key = notBlank(c.getApiKey()) ? c.getApiKey().trim() : c.getFallbackApiKey().trim();
        if (!notBlank(key)) {
            throw new LlmException("gemini API key is not configured");
        }

        ObjectNode body = mapper.createObjectNode();
        if (notBlank(systemPrompt)) {
            ObjectNode sysInstruction = body.putObject("systemInstruction");
            sysInstruction.putArray("parts").addObject().put("text", systemPrompt);
        }
        ArrayNode contents = body.putArray("contents");
        for (ChatTurn turn : turns) {
            if (turn == null || turn.text() == null || turn.text().isBlank()) continue;
            ObjectNode item = contents.addObject();
            item.put("role", "model".equalsIgnoreCase(turn.role()) ? "model" : "user");
            item.putArray("parts").addObject().put("text", turn.text());
        }

        ObjectNode generationConfig = body.putObject("generationConfig");
        generationConfig.put("temperature", props.getLlm().getTemperature());

        JsonNode root;
        if (key.startsWith("AQ.")) {
            String vertexUrl = c.normalizedVertexExpressBaseUrl()
                    + "/models/" + c.getModel() + ":generateContent?key="
                    + URLEncoder.encode(key, StandardCharsets.UTF_8);
            try {
                root = postJson(vertexUrl, body, Map.of());
            } catch (LlmException ex) {
                if (ex.statusCode() >= 400 && ex.statusCode() < 500) {
                    String studioUrl = c.normalizedBaseUrl() + "/models/" + c.getModel() + ":generateContent";
                    root = postJson(studioUrl, body, Map.of("x-goog-api-key", key));
                } else {
                    throw ex;
                }
            }
        } else {
            String url = c.normalizedBaseUrl() + "/models/" + c.getModel() + ":generateContent";
            root = postJson(url, body, Map.of("x-goog-api-key", key));
        }

        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            throw new LlmException("gemini returned no candidates");
        }
        StringBuilder sb = new StringBuilder();
        for (JsonNode part : candidates.get(0).path("content").path("parts")) {
            sb.append(part.path("text").asText(""));
        }
        String out = sanitize(sb.toString());
        if (out.isBlank()) {
            throw new LlmException("gemini returned an empty completion");
        }
        return out;
    }
}

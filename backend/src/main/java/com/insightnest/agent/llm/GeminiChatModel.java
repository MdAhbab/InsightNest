package com.insightnest.agent.llm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Google Gemini provider (Generative Language API {@code :generateContent}).
 * Supports both single-turn {@link #complete(String, String)} and multi-turn
 * {@link #completeChat(String, List)} conversations. Active whenever
 * {@code GEMINI_API_KEY} is set in {@code backend/.env}.
 */
@Component
public class GeminiChatModel extends AbstractHttpChatModel {

    /** Multi-turn message; {@code role} must be {@code "user"} or {@code "model"}. */
    public record ChatTurn(String role, String text) {}

    public GeminiChatModel(ObjectMapper mapper, AgentLlmProperties props) {
        super(mapper, props);
    }

    @Override
    public String providerName() {
        return "gemini";
    }

    @Override
    public boolean isConfigured() {
        return notBlank(props.getGemini().getApiKey());
    }

    @Override
    public String complete(String systemPrompt, String userPrompt) {
        return completeChat(systemPrompt, List.of(new ChatTurn("user", userPrompt)));
    }

    public String completeChat(String systemPrompt, List<ChatTurn> turns) {
        AgentLlmProperties.Provider c = props.getGemini();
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

        String url = c.normalizedBaseUrl() + "/models/" + c.getModel() + ":generateContent";
        JsonNode root = postJson(url, body, Map.of("x-goog-api-key", c.getApiKey()));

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

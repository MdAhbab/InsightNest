package com.insightnest.agent.llm;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Groq Cloud free-quota OpenAI-compatible provider
 * ({@code https://api.groq.com/openai/v1/chat/completions}).
 * Supports both primary and fallback {@code gsk_...} keys and multi-turn chats.
 */
@Component
public class GroqChatModel extends AbstractHttpChatModel {

    public GroqChatModel(ObjectMapper mapper, AgentLlmProperties props) {
        super(mapper, props);
    }

    @Override
    public String providerName() {
        return "groq";
    }

    @Override
    public boolean isConfigured() {
        AgentLlmProperties.Provider g = props.getGroq();
        return notBlank(g.getApiKey()) || notBlank(g.getFallbackApiKey());
    }

    @Override
    public String complete(String systemPrompt, String userPrompt) {
        AgentLlmProperties.Provider g = props.getGroq();
        String key = notBlank(g.getApiKey()) ? g.getApiKey() : g.getFallbackApiKey();
        return completeWith(
                key,
                notBlank(g.getModel()) ? g.getModel() : "llama-3.3-70b-versatile",
                props.getLlm().getTemperature(),
                props.getLlm().getTimeoutSeconds(),
                systemPrompt,
                List.of(new GeminiChatModel.ChatTurn("user", userPrompt))
        );
    }

    public String completeWith(
            String apiKey,
            String model,
            double temperature,
            int timeoutSeconds,
            String systemPrompt,
            List<GeminiChatModel.ChatTurn> turns
    ) {
        if (!notBlank(apiKey)) {
            throw new LlmException("groq API key is not configured");
        }
        AgentLlmProperties.Provider g = props.getGroq();
        ObjectNode body = mapper.createObjectNode();
        body.put("model", model);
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
            String role = ("model".equalsIgnoreCase(turn.role()) || "assistant".equalsIgnoreCase(turn.role()))
                    ? "assistant"
                    : "user";
            msg.put("role", role);
            msg.put("content", turn.text());
        }

        String base = g.normalizedBaseUrl();
        String endpoint = base.endsWith("/chat/completions") ? base : base + "/chat/completions";
        JsonNode root = postJson(
                endpoint,
                body,
                Map.of("Authorization", "Bearer " + apiKey.trim()),
                timeoutSeconds
        );

        JsonNode choices = root.path("choices");
        if (!choices.isArray() || choices.isEmpty()) {
            throw new LlmException("groq returned no choices");
        }
        String out = sanitize(choices.get(0).path("message").path("content").asText(""));
        if (out.isBlank()) {
            throw new LlmException("groq returned an empty completion");
        }
        return out;
    }
}

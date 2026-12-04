package com.insightnest.agent.llm;

import com.insightnest.admin.ai.AiProviderCascadeService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Orchestrates LLM completions across configured providers. When {@link AiProviderCascadeService}
 * is injected, delegates directly to the Admin-governed multi-key / multi-model cascade
 * (Gemini 2.5–3.8 Flash/Flash-Lite -> Groq free-quota -> OpenAI -> Ollama) with smart cooldowns.
 * Preserves the 4-argument constructor for existing unit tests.
 */
@Component
public class ResilientChatModel {

    private static final Logger log = LoggerFactory.getLogger(ResilientChatModel.class);

    private final List<ChatModel> providers;
    private final AgentLlmProperties props;
    private final AiProviderCascadeService cascadeService;

    public ResilientChatModel(OllamaChatModel ollama,
                              OpenAiChatModel openai,
                              GeminiChatModel gemini,
                              AgentLlmProperties props) {
        this(ollama, openai, gemini, null, props, null);
    }

    @Autowired
    public ResilientChatModel(OllamaChatModel ollama,
                              OpenAiChatModel openai,
                              GeminiChatModel gemini,
                              GroqChatModel groq,
                              AgentLlmProperties props,
                              AiProviderCascadeService cascadeService) {
        List<ChatModel> list = new ArrayList<>();
        if (gemini != null) list.add(gemini);
        if (groq != null) list.add(groq);
        if (openai != null) list.add(openai);
        if (ollama != null) list.add(ollama);
        this.providers = List.copyOf(list);
        this.props = props;
        this.cascadeService = cascadeService;
    }

    public String complete(String systemPrompt, String userPrompt) {
        if (cascadeService != null) {
            return cascadeService.complete(systemPrompt, userPrompt);
        }

        List<ChatModel> ordered = ordered();
        LlmException last = null;
        boolean anyConfigured = false;

        for (ChatModel model : ordered) {
            if (!model.isConfigured()) {
                continue;
            }
            anyConfigured = true;
            try {
                String out = model.complete(systemPrompt, userPrompt);
                if (out != null && !out.isBlank()) {
                    log.debug("agent completion served by provider '{}'", model.providerName());
                    return out;
                }
            } catch (RuntimeException e) {
                last = (e instanceof LlmException le) ? le
                        : new LlmException(model.providerName() + " failed: " + e.getMessage(), e);
                log.warn("LLM provider '{}' failed, trying next: {}", model.providerName(), e.getMessage());
            }
        }

        if (!anyConfigured) {
            throw new LlmException("no LLM provider is configured (check agent.llm.providers and API keys)");
        }
        throw (last != null) ? last : new LlmException("all LLM providers returned empty completions");
    }

    /** Providers in configured precedence; any not named are appended in declaration order. */
    private List<ChatModel> ordered() {
        Map<String, ChatModel> byName = new LinkedHashMap<>();
        for (ChatModel m : providers) {
            byName.put(m.providerName(), m);
        }
        List<ChatModel> result = new ArrayList<>();
        String configured = props.getLlm().getProviders();
        if (configured != null) {
            for (String token : configured.split(",")) {
                ChatModel m = byName.get(token.trim().toLowerCase());
                if (m != null && !result.contains(m)) {
                    result.add(m);
                }
            }
        }
        for (ChatModel m : providers) {
            if (!result.contains(m)) {
                result.add(m);
            }
        }
        return result;
    }
}

package com.insightnest.admin.ai.dto;

import java.util.List;

public record UpdateAdminAiConfigRequest(
        Boolean enabled,
        List<String> providerOrder,
        String geminiPrimaryKey,
        Boolean clearGeminiPrimaryKey,
        String geminiFallbackKey,
        Boolean clearGeminiFallbackKey,
        String groqPrimaryKey,
        Boolean clearGroqPrimaryKey,
        String groqFallbackKey,
        Boolean clearGroqFallbackKey,
        List<String> geminiModels,
        List<String> groqModels,
        Double temperature,
        Integer timeoutSeconds
) {
}

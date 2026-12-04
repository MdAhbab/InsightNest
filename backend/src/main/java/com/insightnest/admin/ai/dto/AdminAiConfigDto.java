package com.insightnest.admin.ai.dto;

import java.util.List;

public record AdminAiConfigDto(
        boolean enabled,
        List<String> providerOrder,
        String geminiPrimaryKeyMasked,
        boolean geminiPrimaryConfigured,
        String geminiFallbackKeyMasked,
        boolean geminiFallbackConfigured,
        String groqPrimaryKeyMasked,
        boolean groqPrimaryConfigured,
        String groqFallbackKeyMasked,
        boolean groqFallbackConfigured,
        List<String> geminiModels,
        List<String> availableGeminiCatalog,
        List<String> groqModels,
        List<String> availableGroqCatalog,
        double temperature,
        int timeoutSeconds,
        long totalCallsSucceeded,
        long totalFallbacksTriggered,
        String lastActiveProvider,
        String lastActiveModel,
        List<ModelHealthEntryDto> modelHealth,
        String updatedAt
) {
}

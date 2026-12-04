package com.insightnest.admin.ai.dto;

public record ProbeAttemptDto(
        String provider,
        String keySlot,
        String model,
        String endpointMode,
        boolean success,
        long latencyMs,
        String detail
) {
}

package com.insightnest.admin.ai.dto;

public record ModelHealthEntryDto(
        String provider,
        String model,
        String keySlot,
        boolean coolingDown,
        long cooldownRemainingSeconds,
        String lastError
) {
}

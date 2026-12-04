package com.insightnest.admin.ai.dto;

import java.util.List;

public record AdminAiProbeResponse(
        boolean anyLiveProviderSucceeded,
        String resolvedProvider,
        String resolvedModel,
        long latencyMs,
        String sampleReply,
        List<ProbeAttemptDto> attempts
) {
}

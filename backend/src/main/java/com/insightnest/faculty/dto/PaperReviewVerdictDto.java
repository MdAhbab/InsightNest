package com.insightnest.faculty.dto;

import java.util.List;

public record PaperReviewVerdictDto(
        Long materialId,
        boolean verified,
        int comprehensionScore,
        List<String> matchedSections,
        List<String> missingSections,
        boolean abstractCopyPasteDetected,
        String feedback,
        String providerUsed,
        GateStatusResponse gateStatus
) {
}

package com.insightnest.ml.dto;

import java.util.List;

public record AdmissionReadinessDto(
        String targetType,
        Long targetId,
        String targetTitle,
        int probabilityPercent,
        int baselinePercent,
        int deltaPercent,
        String readinessBand,
        String modelLabel,
        double vectorCosine,
        boolean whatIfApplied,
        boolean whatIfLockedForFree,
        List<FeatureAttributionDto> featureAttributions,
        List<String> actionableGaps
) {
}

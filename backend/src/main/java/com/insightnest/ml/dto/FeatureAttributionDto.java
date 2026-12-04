package com.insightnest.ml.dto;

public record FeatureAttributionDto(
        String feature,
        String valueSummary,
        double contributionPoints,
        boolean positive
) {
}

package com.insightnest.ml.dto;

import java.util.Map;

public record VectorStatusDto(
        int totalVectors,
        int dimension,
        String provider,
        String hybridEngine,
        Map<String, Integer> countsByEntity,
        String lastIndexedAt
) {
}

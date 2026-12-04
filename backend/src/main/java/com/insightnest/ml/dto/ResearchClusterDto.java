package com.insightnest.ml.dto;

import java.util.List;

public record ResearchClusterDto(
        int clusterId,
        String label,
        List<String> topKeywords,
        int memberCount,
        String sampleQuery,
        List<ClusterExemplarDto> exemplars
) {
}

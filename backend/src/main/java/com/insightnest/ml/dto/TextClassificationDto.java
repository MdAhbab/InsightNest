package com.insightnest.ml.dto;

import java.util.List;

public record TextClassificationDto(
        String primaryDiscipline,
        int confidencePercent,
        String suggestedCategory,
        List<String> suggestedTags,
        String modelLabel,
        List<DisciplineProbabilityDto> distribution
) {
}

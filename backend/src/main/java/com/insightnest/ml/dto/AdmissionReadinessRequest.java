package com.insightnest.ml.dto;

public record AdmissionReadinessRequest(
        String targetType,
        Long targetId,
        Double hypotheticalCgpa,
        Double hypotheticalIelts,
        Integer extraPublications,
        Integer extraProjects
) {
}

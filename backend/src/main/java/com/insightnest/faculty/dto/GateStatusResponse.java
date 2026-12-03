package com.insightnest.faculty.dto;

import java.util.List;

public record GateStatusResponse(
        Long facultyId,
        String facultyName,
        int requiredCount,
        int readCount,
        boolean dmUnlocked,
        List<MissingMaterialDto> missingMaterials
) {
}

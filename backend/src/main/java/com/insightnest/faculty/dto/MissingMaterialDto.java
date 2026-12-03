package com.insightnest.faculty.dto;

import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialType;

public record MissingMaterialDto(
        Long id,
        String title,
        FacultyMaterialType materialType
) {
    public static MissingMaterialDto from(FacultyMaterial material) {
        return new MissingMaterialDto(material.getId(), material.getTitle(), material.getMaterialType());
    }
}

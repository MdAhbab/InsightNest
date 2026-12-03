package com.insightnest.faculty.dto;

import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialRead;
import com.insightnest.faculty.FacultyMaterialType;

import java.time.Instant;

public record FacultyMaterialResponse(
        Long id,
        Long facultyId,
        String facultyName,
        String title,
        FacultyMaterialType materialType,
        Integer publicationYear,
        String venue,
        String summary,
        String keyTakeaways,
        String contentText,
        String externalUrl,
        String fileName,
        boolean hasUploadedFile,
        boolean requiredForContact,
        Integer estimatedReadMinutes,
        Integer displayOrder,
        boolean readByMe,
        Instant readAt,
        String myReflectionNote,
        Instant createdAt,
        Instant updatedAt,
        long readerCount
) {
    public static FacultyMaterialResponse from(FacultyMaterial material, FacultyMaterialRead readRecord) {
        return from(material, readRecord, 0L);
    }

    public static FacultyMaterialResponse from(FacultyMaterial material, FacultyMaterialRead readRecord, long readerCount) {
        return new FacultyMaterialResponse(
                material.getId(),
                material.getFaculty() != null ? material.getFaculty().getId() : null,
                material.getFaculty() != null ? material.getFaculty().getFullName() : null,
                material.getTitle(),
                material.getMaterialType(),
                material.getPublicationYear(),
                material.getVenue(),
                material.getSummary(),
                material.getKeyTakeaways(),
                material.getContentText(),
                material.getExternalUrl(),
                material.getFileName(),
                material.getFilePath() != null && !material.getFilePath().isBlank(),
                material.isRequiredForContact(),
                material.getEstimatedReadMinutes(),
                material.getDisplayOrder(),
                readRecord != null,
                readRecord != null ? readRecord.getReadAt() : null,
                readRecord != null ? readRecord.getReflectionNote() : null,
                material.getCreatedAt(),
                material.getUpdatedAt(),
                readerCount
        );
    }
}

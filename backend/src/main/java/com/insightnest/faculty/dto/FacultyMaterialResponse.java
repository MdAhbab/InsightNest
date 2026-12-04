package com.insightnest.faculty.dto;

import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialOutlineUtil;
import com.insightnest.faculty.FacultyMaterialRead;
import com.insightnest.faculty.FacultyMaterialType;

import java.time.Instant;
import java.util.List;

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
        String doi,
        List<String> sectionOutline,
        String fileName,
        boolean hasUploadedFile,
        boolean requiredForContact,
        Integer estimatedReadMinutes,
        Integer displayOrder,
        boolean readByMe,
        Instant readAt,
        String myReflectionNote,
        Integer myComprehensionScore,
        boolean myReviewVerified,
        List<String> myMatchedSections,
        String myJudgeFeedback,
        Instant createdAt,
        Instant updatedAt,
        long readerCount
) {
    public static FacultyMaterialResponse from(FacultyMaterial material, FacultyMaterialRead readRecord) {
        return from(material, readRecord, 0L, false);
    }

    public static FacultyMaterialResponse from(FacultyMaterial material, FacultyMaterialRead readRecord, long readerCount) {
        return from(material, readRecord, readerCount, false);
    }

    public static FacultyMaterialResponse from(FacultyMaterial material,
                                               FacultyMaterialRead readRecord,
                                               long readerCount,
                                               boolean redactContentText) {
        String resolvedDoi = FacultyMaterialOutlineUtil.normalizeDoi(material.getDoi(), material.getExternalUrl());
        String resolvedExternalUrl = material.getExternalUrl();
        if ((resolvedExternalUrl == null || resolvedExternalUrl.isBlank()) && resolvedDoi != null) {
            resolvedExternalUrl = "https://doi.org/" + resolvedDoi;
        }
        List<String> sectionOutline = FacultyMaterialOutlineUtil.resolveSectionOutline(material);
        boolean verifiedRead = readRecord != null && readRecord.isReviewVerified();
        List<String> myMatchedSections = readRecord != null
                ? FacultyMaterialOutlineUtil.fromJsonArray(readRecord.getMatchedSectionsJson())
                : List.of();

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
                redactContentText ? "" : (material.getContentText() != null ? material.getContentText() : ""),
                resolvedExternalUrl,
                resolvedDoi,
                sectionOutline,
                material.getFileName(),
                material.getFilePath() != null && !material.getFilePath().isBlank(),
                material.isRequiredForContact(),
                material.getEstimatedReadMinutes(),
                material.getDisplayOrder(),
                verifiedRead,
                readRecord != null ? readRecord.getReadAt() : null,
                readRecord != null ? readRecord.getReflectionNote() : null,
                readRecord != null ? readRecord.getComprehensionScore() : null,
                verifiedRead,
                myMatchedSections,
                readRecord != null ? readRecord.getJudgeFeedback() : null,
                material.getCreatedAt(),
                material.getUpdatedAt(),
                readerCount
        );
    }
}

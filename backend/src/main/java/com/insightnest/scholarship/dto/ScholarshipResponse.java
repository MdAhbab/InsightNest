package com.insightnest.scholarship.dto;

import com.insightnest.scholarship.Scholarship;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record ScholarshipResponse(Long id, String title, String description, String eligibility,
                                  String applicationProcedure, String officialUrl,
                                  LocalDate deadline, String funder, BigDecimal amount, String currency,
                                  String region, String level, boolean archived, String imageUrl, Instant createdAt) {
    public static ScholarshipResponse from(Scholarship scholarship) {
        if (scholarship == null) {
            return null;
        }
        return new ScholarshipResponse(scholarship.getId(), scholarship.getTitle(), scholarship.getDescription(),
                scholarship.getEligibility(), scholarship.getApplicationProcedure(), scholarship.getOfficialUrl(),
                scholarship.getDeadline(), scholarship.getFunder(),
                scholarship.getAmount(), scholarship.getCurrency(), scholarship.getRegion(),
                scholarship.getLevel(), scholarship.isArchived(), scholarship.getImageUrl(), scholarship.getCreatedAt());
    }
}

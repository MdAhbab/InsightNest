package com.insightnest.publishing.dto;

import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.VenueType;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;

public record AcademicVenueDto(
        Long id,
        String name,
        String shortName,
        VenueType venueType,
        String publisher,
        String field,
        String subfields,
        String aimsAndScope,
        List<String> keywords,
        String quartileOrTier,
        String impactMetric,
        boolean openAccess,
        Integer apcUsd,
        Integer avgReviewWeeks,
        Double acceptanceRatePct,
        LocalDate nextDeadline,
        String submissionUrl,
        String formattingNotes,
        String issn,
        String indexing,
        String reviewModel,
        String pageOrWordLimit,
        String templateFormat,
        LocalDate abstractDeadline,
        String waiverSummary
) {
    public static AcademicVenueDto from(AcademicVenue v) {
        List<String> kw = v.getKeywords() == null || v.getKeywords().isBlank()
                ? List.of()
                : Arrays.stream(v.getKeywords().split("[,;|]"))
                        .map(String::trim)
                        .filter(s -> !s.isEmpty())
                        .toList();
        return new AcademicVenueDto(
                v.getId(),
                v.getName(),
                v.getShortName(),
                v.getVenueType(),
                v.getPublisher(),
                v.getField(),
                v.getSubfields(),
                v.getAimsAndScope(),
                kw,
                v.getQuartileOrTier(),
                v.getImpactMetric(),
                v.isOpenAccess(),
                v.getApcUsd(),
                v.getAvgReviewWeeks(),
                v.getAcceptanceRatePct(),
                v.getNextDeadline(),
                v.getSubmissionUrl(),
                v.getFormattingNotes(),
                v.getIssn(),
                v.getIndexing(),
                v.getReviewModel(),
                v.getPageOrWordLimit(),
                v.getTemplateFormat(),
                v.getAbstractDeadline(),
                v.getWaiverSummary()
        );
    }
}

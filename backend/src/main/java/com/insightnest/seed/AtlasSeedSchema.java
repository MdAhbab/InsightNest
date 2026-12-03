package com.insightnest.seed;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.util.List;

/**
 * Canonical JSON schema for regional real-world academic atlas seed packs
 * ({@code seed/atlas_west_eu.json} and {@code seed/atlas_asia_oceania_bd.json}).
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record AtlasSeedSchema(
        String regionPackName,
        List<UniversitySeed> universities,
        List<ProgramSeed> programs,
        List<ScholarshipSeed> scholarships,
        List<FacultySeed> faculty,
        List<ResearchProjectSeed> researchProjects,
        List<FacultyMaterialSeed> facultyMaterials,
        List<VenueSeed> academicVenues,
        List<FundingCampaignSeed> fundingCampaigns
) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record UniversitySeed(
            String name,
            String country,
            String city,
            Integer ranking,
            Integer foundedYear,
            Integer studentCount,
            String website,
            String imageUrl,
            String description,
            List<String> tags,
            List<String> topDepartments
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ProgramSeed(
            String universityName,
            String name,
            String type,
            String department,
            String duration,
            String tuition,
            String applicationDeadline,
            String officialUrl,
            String imageUrl,
            String description,
            String applicationProcedure
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ScholarshipSeed(
            String title,
            String funder,
            String region,
            String level,
            BigDecimal amount,
            String currency,
            String deadline,
            String officialUrl,
            String imageUrl,
            String description,
            String eligibility,
            String applicationProcedure
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record FacultySeed(
            String fullName,
            String email,
            String academicTitle,
            String institution,
            String department,
            String labName,
            String orcidId,
            Integer hIndex,
            Integer citationsCount,
            boolean acceptingStudents,
            String intakeNote,
            String officeHours,
            String expertise,
            String researchInterests,
            String taughtCourses,
            String publications,
            String websiteUrl,
            String bio
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ResearchProjectSeed(
            String piEmail,
            String title,
            String lab,
            String institution,
            String field,
            Integer openings,
            String deadline,
            String requiredSkills,
            String tags,
            String imageUrl,
            String description
    ) {}

    /**
     * Copyright-compliant paper entry: shares ONLY title, venue, year, DOI, abstract (summary),
     * and section headings publicly; {@code privateSectionDigest} stays server-side exclusively
     * for the AI Paper Review Cross-Check Judge and AI Viva Simulator.
     */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record FacultyMaterialSeed(
            String facultyEmail,
            String title,
            String materialType,
            Integer publicationYear,
            String venue,
            String doi,
            String externalUrl,
            boolean requiredForContact,
            Integer estimatedReadMinutes,
            String summary,
            String keyTakeaways,
            List<String> sectionOutline,
            String privateSectionDigest
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record VenueSeed(
            String name,
            String acronym,
            String venueType,
            String publisher,
            String field,
            String quartileOrRank,
            Double impactFactor,
            String acceptanceRate,
            Boolean openAccess,
            String apcUsd,
            String waiverSummary,
            String reviewTurnaround,
            String nextDeadline,
            String abstractDeadline,
            String issn,
            String indexing,
            String reviewModel,
            String pageOrWordLimit,
            String templateFormat,
            String websiteUrl,
            String scopeSummary,
            String keywords
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record FundingCampaignSeed(
            String piEmail,
            String title,
            String tagline,
            String field,
            String institution,
            String lab,
            String fundingType,
            BigDecimal goalAmountUsd,
            BigDecimal raisedAmountUsd,
            String deadline,
            boolean hasNdaDossier,
            String publicSummary,
            String ndaSummary,
            String methodologySummary,
            String ethicsStatus
    ) {}
}

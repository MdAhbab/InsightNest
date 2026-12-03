package com.insightnest.profile.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.insightnest.profile.UserProfile;

public record ScholarlyProfileDto(
        String academicTitle,
        String institution,
        String department,
        String orcidId,
        String googleScholarUrl,
        String githubUrl,
        String websiteUrl,
        String linkedInUrl,
        boolean acceptingStudents,
        String intakeNote,
        String officeHours,
        @JsonProperty("hIndex") Integer hIndex,
        Integer citationsCount,
        String funderOrganization,
        String funderFocusAreas,
        String funderTicketRange,
        String bio
) {
    public static ScholarlyProfileDto empty() {
        return new ScholarlyProfileDto(
                null, null, null, null, null, null, null, null,
                false, null, null, null, null, null, null, null, null
        );
    }

    public static ScholarlyProfileDto from(UserProfile profile) {
        if (profile == null) {
            return empty();
        }
        return new ScholarlyProfileDto(
                profile.getAcademicTitle(),
                profile.getInstitution(),
                profile.getDepartment(),
                profile.getOrcidId(),
                profile.getGoogleScholarUrl(),
                profile.getGithubUrl(),
                profile.getWebsiteUrl(),
                profile.getLinkedInUrl(),
                profile.isAcceptingStudents(),
                profile.getIntakeNote(),
                profile.getOfficeHours(),
                profile.getHIndex(),
                profile.getCitationsCount(),
                profile.getFunderOrganization(),
                profile.getFunderFocusAreas(),
                profile.getFunderTicketRange(),
                profile.getBio()
        );
    }
}

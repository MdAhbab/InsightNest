package com.insightnest.user.dto;

import com.insightnest.community.dto.BlogPostResponse;
import com.insightnest.forum.dto.ThreadResponse;
import com.insightnest.profile.dto.FacultyProfileResponse;
import com.insightnest.profile.dto.LearnerProfileResponse;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.program.dto.ProgramApplicationResponse;
import com.insightnest.saved.dto.SavedItemResponse;
import com.insightnest.scholarship.dto.ScholarshipApplicationResponse;

import java.time.Instant;
import java.util.List;

public record AccountDossierExportDto(
        Instant exportedAt,
        UserResponse user,
        ScholarlyProfileDto scholarlyProfile,
        LearnerProfileResponse learnerProfile,
        FacultyProfileResponse facultyProfile,
        UserPreferencesDto preferences,
        List<SavedItemResponse> savedItems,
        List<ProgramApplicationResponse> programApplications,
        List<ScholarshipApplicationResponse> scholarshipApplications,
        List<BlogPostResponse> blogPosts,
        List<ThreadResponse> forumThreads
) {
}

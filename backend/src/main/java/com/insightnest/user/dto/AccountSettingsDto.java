package com.insightnest.user.dto;

import com.insightnest.profile.dto.FacultyProfileResponse;
import com.insightnest.profile.dto.LearnerProfileResponse;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.profile.dto.UserPreferencesDto;

public record AccountSettingsDto(
        UserResponse user,
        ScholarlyProfileDto scholarlyProfile,
        LearnerProfileResponse learnerProfile,
        FacultyProfileResponse facultyProfile,
        UserPreferencesDto preferences,
        long activeSessionCount
) {
}

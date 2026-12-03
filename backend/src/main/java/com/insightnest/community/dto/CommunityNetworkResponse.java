package com.insightnest.community.dto;

import com.insightnest.user.Role;

import java.util.List;
import java.util.Set;

public record CommunityNetworkResponse(
        List<SuggestedPersonDto> suggestedPeople,
        List<ResearchCircleDto> activeCircles,
        long followingCount,
        long followerCount
) {
    public record SuggestedPersonDto(
            Long userId,
            String fullName,
            Set<Role> roles,
            String headline,
            String department,
            boolean openToCollaborate,
            long followerCount,
            long blogCount,
            long projectCount,
            boolean following
    ) {
    }

    public record ResearchCircleDto(
            String name,
            String topic,
            int membersCount,
            String description
    ) {
    }
}

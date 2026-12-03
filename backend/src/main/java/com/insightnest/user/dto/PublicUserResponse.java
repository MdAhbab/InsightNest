package com.insightnest.user.dto;

import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.user.Role;
import com.insightnest.user.User;

import java.time.Instant;
import java.util.Set;

public record PublicUserResponse(
        Long id,
        String fullName,
        Set<Role> roles,
        Instant joinedAt,
        PublicLearnerProfile learnerProfile,
        PublicFacultyProfile facultyProfile,
        ScholarlyProfileDto scholarlyProfile,
        long followerCount,
        long followingCount,
        boolean followedByMe
) {

    public record PublicLearnerProfile(
            String bio,
            String educationHistory,
            String cgpa,
            String ieltsScore,
            String projects,
            String publications,
            String hobbies,
            String nationality,
            String socialLinks
    ) {
        public static PublicLearnerProfile from(LearnerProfile p) {
            return new PublicLearnerProfile(
                    p.getBio(),
                    p.getEducationHistory(),
                    p.getCgpa(),
                    p.getIeltsScore(),
                    p.getProjects(),
                    p.getPublications(),
                    p.getHobbies(),
                    p.getNationality(),
                    p.getSocialLinks()
            );
        }
    }

    public record PublicFacultyProfile(
            String bio,
            String expertise,
            String researchInterests,
            String taughtCourses,
            String publications,
            String department,
            String website,
            String linkedIn
    ) {
        public static PublicFacultyProfile from(FacultyProfile p) {
            return new PublicFacultyProfile(
                    p.getBio(),
                    p.getExpertise(),
                    p.getResearchInterests(),
                    p.getTaughtCourses(),
                    p.getPublications(),
                    p.getDepartment(),
                    p.getWebsite(),
                    p.getLinkedIn()
            );
        }
    }

    public static PublicUserResponse from(User user, LearnerProfile learner, FacultyProfile faculty) {
        return from(user, learner, faculty, null, 0L, 0L, false);
    }

    public static PublicUserResponse from(
            User user,
            LearnerProfile learner,
            FacultyProfile faculty,
            ScholarlyProfileDto scholarlyProfile,
            long followerCount,
            long followingCount,
            boolean followedByMe
    ) {
        PublicLearnerProfile lp = learner != null ? PublicLearnerProfile.from(learner) : null;
        PublicFacultyProfile fp = faculty != null ? PublicFacultyProfile.from(faculty) : null;
        return new PublicUserResponse(
                user.getId(),
                user.getFullName(),
                user.getRoles(),
                user.getCreatedAt(),
                lp,
                fp,
                scholarlyProfile,
                followerCount,
                followingCount,
                followedByMe
        );
    }
}

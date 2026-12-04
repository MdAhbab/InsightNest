package com.insightnest.profile;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.config.SecurityUrlAndFileValidator;
import com.insightnest.exception.ApiException;
import com.insightnest.profile.dto.FacultyAvailabilityRequest;
import com.insightnest.profile.dto.FacultyProfileRequest;
import com.insightnest.profile.dto.LearnerProfileRequest;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.dto.UpdateAccountSettingsRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.regex.Pattern;

@Service
public class ProfileService {
    private static final Pattern ORCID_PATTERN = Pattern.compile("^\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$");

    private final LearnerProfileRepository learnerProfileRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final UserProfileRepository userProfileRepository;
    private final ObjectMapper objectMapper;

    public ProfileService(LearnerProfileRepository learnerProfileRepository,
                          FacultyProfileRepository facultyProfileRepository) {
        this(learnerProfileRepository, facultyProfileRepository, null, new ObjectMapper());
    }

    @Autowired
    public ProfileService(LearnerProfileRepository learnerProfileRepository,
                          FacultyProfileRepository facultyProfileRepository,
                          UserProfileRepository userProfileRepository,
                          ObjectMapper objectMapper) {
        this.learnerProfileRepository = learnerProfileRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.userProfileRepository = userProfileRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    public LearnerProfile getLearnerProfile(User user) {
        return learnerProfileRepository.findByUser(user)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Learner profile not found"));
    }

    public Optional<LearnerProfile> findLearnerProfile(User user) {
        return learnerProfileRepository.findByUser(user);
    }

    public FacultyProfile getFacultyProfile(User user) {
        return facultyProfileRepository.findByUser(user)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty profile not found"));
    }

    public Optional<FacultyProfile> findFacultyProfile(User user) {
        return facultyProfileRepository.findByUser(user);
    }

    public Optional<UserProfile> findUserProfile(User user) {
        if (user == null || userProfileRepository == null) {
            return Optional.empty();
        }
        return userProfileRepository.findByUser(user);
    }

    @Transactional
    public UserProfile getOrCreateUserProfile(User user) {
        if (userProfileRepository == null) {
            UserProfile p = new UserProfile();
            p.setUser(user);
            return p;
        }
        return userProfileRepository.findByUser(user).orElseGet(() -> {
            UserProfile created = new UserProfile();
            created.setUser(user);
            return userProfileRepository.save(created);
        });
    }

    public UserPreferencesDto getPreferences(User user) {
        if (user == null || userProfileRepository == null) {
            return UserPreferencesDto.defaults();
        }
        return userProfileRepository.findByUser(user)
                .map(this::parsePreferences)
                .orElseGet(UserPreferencesDto::defaults);
    }

    public UserPreferencesDto getPreferencesByUserId(Long userId) {
        if (userId == null || userProfileRepository == null) {
            return UserPreferencesDto.defaults();
        }
        return userProfileRepository.findByUserId(userId)
                .map(this::parsePreferences)
                .orElseGet(UserPreferencesDto::defaults);
    }

    public UserPreferencesDto parsePreferences(UserProfile profile) {
        if (profile == null || profile.getPreferencesJson() == null || profile.getPreferencesJson().isBlank()) {
            return UserPreferencesDto.defaults();
        }
        try {
            UserPreferencesDto parsed = objectMapper.readValue(profile.getPreferencesJson(), UserPreferencesDto.class);
            return parsed != null ? parsed.sanitized() : UserPreferencesDto.defaults();
        } catch (Exception ex) {
            return UserPreferencesDto.defaults();
        }
    }

    @Transactional
    public LearnerProfile updateLearner(User user, LearnerProfileRequest request) {
        if (!user.getRoles().contains(Role.LEARNER)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not a learner");
        }
        LearnerProfile profile = learnerProfileRepository.findByUser(user).orElseGet(() -> {
            LearnerProfile created = new LearnerProfile();
            created.setUser(user);
            return created;
        });
        if (request.getEducationHistory() != null) profile.setEducationHistory(request.getEducationHistory());
        if (request.getCgpa() != null) profile.setCgpa(request.getCgpa());
        if (request.getIeltsScore() != null) profile.setIeltsScore(request.getIeltsScore());
        if (request.getProjects() != null) profile.setProjects(request.getProjects());
        if (request.getPublications() != null) profile.setPublications(request.getPublications());
        if (request.getHobbies() != null) profile.setHobbies(request.getHobbies());
        if (request.getNationality() != null) profile.setNationality(request.getNationality());
        if (request.getSocialLinks() != null) {
            SecurityUrlAndFileValidator.assertNoDangerousUriScheme(request.getSocialLinks(), "socialLinks");
            profile.setSocialLinks(request.getSocialLinks());
        }
        if (request.getBio() != null) profile.setBio(request.getBio());
        return learnerProfileRepository.save(profile);
    }

    @Transactional
    public FacultyProfile updateFaculty(User user, FacultyProfileRequest request) {
        if (!user.getRoles().contains(Role.FACULTY)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not faculty");
        }
        FacultyProfile profile = facultyProfileRepository.findByUser(user).orElseGet(() -> {
            FacultyProfile created = new FacultyProfile();
            created.setUser(user);
            return created;
        });
        // Preserve omitted (null) fields so partial saves never wipe publications or other data.
        if (request.getExpertise() != null) profile.setExpertise(request.getExpertise());
        if (request.getResearchInterests() != null) profile.setResearchInterests(request.getResearchInterests());
        if (request.getDepartment() != null) profile.setDepartment(request.getDepartment());
        if (request.getWebsite() != null) {
            profile.setWebsite(SecurityUrlAndFileValidator.sanitizeExternalUrl(request.getWebsite(), "website"));
        }
        if (request.getLinkedIn() != null) {
            profile.setLinkedIn(SecurityUrlAndFileValidator.sanitizeExternalUrl(request.getLinkedIn(), "linkedIn"));
        }
        if (request.getTaughtCourses() != null) profile.setTaughtCourses(request.getTaughtCourses());
        if (request.getPublications() != null) profile.setPublications(request.getPublications());
        if (request.getBio() != null) profile.setBio(request.getBio());
        return facultyProfileRepository.save(profile);
    }

    @Transactional
    public UserProfile updateScholarlyProfile(User user, UpdateAccountSettingsRequest.ScholarlyProfilePatch patch) {
        UserProfile profile = getOrCreateUserProfile(user);
        if (patch == null) {
            return profile;
        }
        if (patch.getAcademicTitle() != null) profile.setAcademicTitle(blankToNull(patch.getAcademicTitle()));
        if (patch.getInstitution() != null) profile.setInstitution(blankToNull(patch.getInstitution()));
        if (patch.getDepartment() != null) profile.setDepartment(blankToNull(patch.getDepartment()));
        if (patch.getOrcidId() != null) profile.setOrcidId(normalizeAndValidateOrcid(patch.getOrcidId()));
        if (patch.getGoogleScholarUrl() != null) {
            profile.setGoogleScholarUrl(SecurityUrlAndFileValidator.sanitizeExternalUrl(
                    patch.getGoogleScholarUrl(), "googleScholarUrl"));
        }
        if (patch.getGithubUrl() != null) {
            profile.setGithubUrl(SecurityUrlAndFileValidator.sanitizeExternalUrl(
                    patch.getGithubUrl(), "githubUrl"));
        }
        if (patch.getWebsiteUrl() != null) {
            profile.setWebsiteUrl(SecurityUrlAndFileValidator.sanitizeExternalUrl(
                    patch.getWebsiteUrl(), "websiteUrl"));
        }
        if (patch.getLinkedInUrl() != null) {
            profile.setLinkedInUrl(SecurityUrlAndFileValidator.sanitizeExternalUrl(
                    patch.getLinkedInUrl(), "linkedInUrl"));
        }
        if (patch.getAcceptingStudents() != null) profile.setAcceptingStudents(patch.getAcceptingStudents());
        if (patch.getIntakeNote() != null) profile.setIntakeNote(blankToNull(patch.getIntakeNote()));
        if (patch.getOfficeHours() != null) profile.setOfficeHours(blankToNull(patch.getOfficeHours()));
        if (patch.getHIndex() != null) profile.setHIndex(Math.max(0, patch.getHIndex()));
        if (patch.getCitationsCount() != null) profile.setCitationsCount(Math.max(0, patch.getCitationsCount()));
        if (patch.getFunderOrganization() != null) profile.setFunderOrganization(blankToNull(patch.getFunderOrganization()));
        if (patch.getFunderFocusAreas() != null) profile.setFunderFocusAreas(blankToNull(patch.getFunderFocusAreas()));
        if (patch.getFunderTicketRange() != null) profile.setFunderTicketRange(blankToNull(patch.getFunderTicketRange()));
        if (patch.getBio() != null) profile.setBio(blankToNull(patch.getBio()));
        return userProfileRepository != null ? userProfileRepository.save(profile) : profile;
    }

    @Transactional
    public UserPreferencesDto updatePreferences(User user, UpdateAccountSettingsRequest.UserPreferencesPatch patch) {
        UserProfile profile = getOrCreateUserProfile(user);
        UserPreferencesDto current = parsePreferences(profile);
        if (patch == null) {
            return current;
        }
        UserPreferencesDto merged = new UserPreferencesDto(
                patch.getInAppNotifications() != null ? patch.getInAppNotifications() : current.inAppNotifications(),
                patch.getSentinelEnabled() != null ? patch.getSentinelEnabled() : current.sentinelEnabled(),
                patch.getSentinelHorizonDays() != null ? patch.getSentinelHorizonDays() : current.sentinelHorizonDays(),
                patch.getDigestCadence() != null ? patch.getDigestCadence() : current.digestCadence(),
                patch.getNotifyDirectMessages() != null ? patch.getNotifyDirectMessages() : current.notifyDirectMessages(),
                patch.getNotifyApplicationUpdates() != null ? patch.getNotifyApplicationUpdates() : current.notifyApplicationUpdates(),
                patch.getNotifyCommunityActivity() != null ? patch.getNotifyCommunityActivity() : current.notifyCommunityActivity(),
                patch.getProfileVisibility() != null ? patch.getProfileVisibility() : current.profileVisibility(),
                patch.getShowInCommunityDirectory() != null ? patch.getShowInCommunityDirectory() : current.showInCommunityDirectory(),
                patch.getAllowDirectMessages() != null ? patch.getAllowDirectMessages() : current.allowDirectMessages(),
                patch.getAutoFillApplications() != null ? patch.getAutoFillApplications() : current.autoFillApplications(),
                patch.getDefaultStatementTemplate() != null ? patch.getDefaultStatementTemplate() : current.defaultStatementTemplate(),
                patch.getCounsellorStyle() != null ? patch.getCounsellorStyle() : current.counsellorStyle(),
                patch.getDefaultAnonymousPledge() != null ? patch.getDefaultAnonymousPledge() : current.defaultAnonymousPledge()
        ).sanitized();

        try {
            profile.setPreferencesJson(objectMapper.writeValueAsString(merged));
            if (userProfileRepository != null) {
                userProfileRepository.save(profile);
            }
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to save user preferences");
        }
        return merged;
    }

    @Transactional
    public ScholarlyProfileDto updateFacultyAvailability(User user, FacultyAvailabilityRequest request) {
        if (!user.getRoles().contains(Role.FACULTY) && !user.getRoles().contains(Role.ADMIN)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only faculty or admin can update student availability");
        }
        UserProfile profile = getOrCreateUserProfile(user);
        profile.setAcceptingStudents(Boolean.TRUE.equals(request.getAcceptingStudents()));
        if (request.getIntakeNote() != null) {
            profile.setIntakeNote(blankToNull(request.getIntakeNote()));
        }
        UserProfile saved = userProfileRepository != null ? userProfileRepository.save(profile) : profile;
        return ScholarlyProfileDto.from(saved);
    }

    public static String normalizeAndValidateOrcid(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim()
                .replaceFirst("^https?://(www\\.)?orcid\\.org/", "")
                .toUpperCase();
        if (!ORCID_PATTERN.matcher(trimmed).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Invalid ORCID iD format. Expected 0000-0002-1825-0097.");
        }
        return trimmed;
    }

    private static String blankToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}

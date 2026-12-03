package com.insightnest.profile;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.exception.ApiException;
import com.insightnest.notification.NotificationRepository;
import com.insightnest.notification.NotificationService;
import com.insightnest.profile.dto.FacultyAvailabilityRequest;
import com.insightnest.profile.dto.FacultyProfileRequest;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.dto.UpdateAccountSettingsRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProfileSettingsAndPrivacyTest {

    @Mock
    private LearnerProfileRepository learnerProfileRepository;
    @Mock
    private FacultyProfileRepository facultyProfileRepository;
    @Mock
    private UserProfileRepository userProfileRepository;
    @Mock
    private NotificationRepository notificationRepository;

    private ProfileService profileService;
    private NotificationService notificationService;

    @BeforeEach
    void setUp() {
        ObjectMapper mapper = new ObjectMapper();
        profileService = new ProfileService(
                learnerProfileRepository,
                facultyProfileRepository,
                userProfileRepository,
                mapper
        );
        notificationService = new NotificationService(notificationRepository, userProfileRepository, mapper);
    }

    private User makeUser(Long id, Role role) {
        User u = new User();
        ReflectionTestUtils.setField(u, "id", id);
        u.setFullName("Dr. Farhan Rahman");
        u.setEmail("farhan@insightnest.com");
        u.setRoles(Set.of(role));
        return u;
    }

    @Test
    void partialFacultyUpdateNeverOverwritesPublicationsToNull() {
        User faculty = makeUser(5L, Role.FACULTY);
        FacultyProfile existing = new FacultyProfile();
        existing.setUser(faculty);
        existing.setDepartment("Civil Engineering");
        existing.setPublications("Rahman et al. (2025), Water Resources Research");
        existing.setExpertise("Hydrology");

        when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.of(existing));
        when(facultyProfileRepository.save(any(FacultyProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        FacultyProfileRequest patch = new FacultyProfileRequest();
        patch.setExpertise("Hydrological ML & Sensing");
        // publications intentionally omitted (null)

        FacultyProfile saved = profileService.updateFaculty(faculty, patch);
        assertEquals("Hydrological ML & Sensing", saved.getExpertise());
        assertEquals("Rahman et al. (2025), Water Resources Research", saved.getPublications());
        assertEquals("Civil Engineering", saved.getDepartment());
    }

    @Test
    void scholarlyProfileNormalizesAndValidatesOrcidId() {
        User user = makeUser(6L, Role.FACULTY);
        UserProfile up = new UserProfile();
        up.setUser(user);

        when(userProfileRepository.findByUser(user)).thenReturn(Optional.of(up));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateAccountSettingsRequest.ScholarlyProfilePatch valid = new UpdateAccountSettingsRequest.ScholarlyProfilePatch();
        valid.setOrcidId("https://orcid.org/0000-0002-1825-009x");
        valid.setAcademicTitle("Professor");
        valid.setHIndex(24);
        UserProfile updated = profileService.updateScholarlyProfile(user, valid);
        assertEquals("0000-0002-1825-009X", updated.getOrcidId());
        assertEquals(24, updated.getHIndex());

        UpdateAccountSettingsRequest.ScholarlyProfilePatch invalid = new UpdateAccountSettingsRequest.ScholarlyProfilePatch();
        invalid.setOrcidId("not-an-orcid");
        ApiException ex = assertThrows(ApiException.class, () -> profileService.updateScholarlyProfile(user, invalid));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void preferencesSanitizeHorizonAndSuppressDisabledNotificationCategories() throws Exception {
        User user = makeUser(8L, Role.LEARNER);
        UserProfile up = new UserProfile();
        up.setUser(user);

        when(userProfileRepository.findByUser(user)).thenReturn(Optional.of(up));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateAccountSettingsRequest.UserPreferencesPatch patch = new UpdateAccountSettingsRequest.UserPreferencesPatch();
        patch.setSentinelHorizonDays(99); // invalid -> sanitized to 14
        patch.setNotifyDirectMessages(false);
        patch.setProfileVisibility("MEMBERS_ONLY");
        patch.setAllowDirectMessages("FOLLOWING_ONLY");

        UserPreferencesDto prefs = profileService.updatePreferences(user, patch);
        assertEquals(14, prefs.sentinelHorizonDays());
        assertFalse(prefs.notifyDirectMessages());
        assertEquals("MEMBERS_ONLY", prefs.profileVisibility());
        assertEquals("FOLLOWING_ONLY", prefs.allowDirectMessages());

        when(userProfileRepository.findByUserId(8L)).thenReturn(Optional.of(up));
        // Direct message notification should be suppressed
        notificationService.notify(user, "New message from Dr. Farhan", "Hello");
        verify(notificationRepository, never()).save(any());

        // Application update should still be delivered
        notificationService.notify(user, "Program application update", "Status changed");
        verify(notificationRepository, times(1)).save(any());
    }

    @Test
    void facultyAvailabilityEndpointUpdatesAcceptingStudentsAndIntakeNote() {
        User faculty = makeUser(12L, Role.FACULTY);
        UserProfile up = new UserProfile();
        up.setUser(faculty);

        when(userProfileRepository.findByUser(faculty)).thenReturn(Optional.of(up));
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        FacultyAvailabilityRequest req = new FacultyAvailabilityRequest();
        req.setAcceptingStudents(true);
        req.setIntakeNote("Accepting 2 PhD scholars for Fall 2027");

        ScholarlyProfileDto dto = profileService.updateFacultyAvailability(faculty, req);
        assertTrue(dto.acceptingStudents());
        assertEquals("Accepting 2 PhD scholars for Fall 2027", dto.intakeNote());
    }
}

package com.insightnest.scholarship;

import com.insightnest.exception.ApiException;
import com.insightnest.scholarship.dto.ScholarshipApplicationRequest;
import com.insightnest.scholarship.dto.ScholarshipRequest;
import com.insightnest.university.University;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ScholarshipServiceTest {
    @Mock
    private ScholarshipRepository scholarshipRepository;
    @Mock
    private ScholarshipApplicationRepository scholarshipApplicationRepository;
    @Mock
    private UserService userService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private ScholarshipService scholarshipService;

    private User learner() {
        User user = new User();
        user.setRoles(Set.of(Role.LEARNER));
        return user;
    }

    private ScholarshipApplicationRequest applicationRequest() {
        ScholarshipApplicationRequest request = new ScholarshipApplicationRequest();
        request.setPersonalStatement("I am eligible.");
        return request;
    }

    @Test
    void applyRejectsAfterDeadline() {
        when(userService.getCurrentUser()).thenReturn(learner());
        Scholarship scholarship = new Scholarship();
        scholarship.setDeadline(LocalDate.now().minusDays(1));
        when(scholarshipRepository.findById(1L)).thenReturn(Optional.of(scholarship));

        ApiException ex = assertThrows(ApiException.class,
                () -> scholarshipService.applyToScholarship(1L, applicationRequest()));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void applyAllowsBeforeDeadline() {
        User user = learner();
        when(userService.getCurrentUser()).thenReturn(user);
        Scholarship scholarship = new Scholarship();
        scholarship.setDeadline(LocalDate.now().plusDays(5));
        when(scholarshipRepository.findById(1L)).thenReturn(Optional.of(scholarship));
        when(scholarshipApplicationRepository.existsByScholarshipAndLearner(scholarship, user)).thenReturn(false);
        when(scholarshipApplicationRepository.save(any(ScholarshipApplication.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ScholarshipApplication application = scholarshipService.applyToScholarship(1L, applicationRequest());
        assertEquals(ScholarshipApplicationStatus.PENDING, application.getStatus());
    }

    @Test
    void universityRepScholarshipMutationsAreScopedToBoundInstitutionWhileAdminIsUnrestricted() {
        University buet = new University();
        ReflectionTestUtils.setField(buet, "id", 10L);
        buet.setName("Bangladesh University of Engineering and Technology");

        User buetRep = new User();
        ReflectionTestUtils.setField(buetRep, "id", 31L);
        buetRep.setRoles(Set.of(Role.UNIVERSITY_REP));
        buetRep.setRepresentedUniversity(buet);

        User admin = new User();
        ReflectionTestUtils.setField(admin, "id", 1L);
        admin.setRoles(Set.of(Role.ADMIN));

        Scholarship otherUniScholarship = new Scholarship();
        ReflectionTestUtils.setField(otherUniScholarship, "id", 55L);
        otherUniScholarship.setTitle("TUM Excellence Fellowship");
        otherUniScholarship.setFunder("Technical University of Munich");
        otherUniScholarship.setUniversityId(20L);

        Scholarship ownLegacyScholarship = new Scholarship();
        ReflectionTestUtils.setField(ownLegacyScholarship, "id", 56L);
        ownLegacyScholarship.setTitle("BUET Merit Grant");
        ownLegacyScholarship.setFunder("Bangladesh University of Engineering and Technology");

        when(scholarshipRepository.findById(55L)).thenReturn(Optional.of(otherUniScholarship));
        when(scholarshipRepository.findById(56L)).thenReturn(Optional.of(ownLegacyScholarship));
        when(scholarshipRepository.save(any(Scholarship.class))).thenAnswer(inv -> inv.getArgument(0));

        ScholarshipRequest req = new ScholarshipRequest();
        req.setTitle("Graduate Engineering Fellowship");

        when(userService.getCurrentUser()).thenReturn(buetRep);
        Scholarship created = scholarshipService.createScholarship(req);
        assertEquals(10L, created.getUniversityId());
        assertEquals("Bangladesh University of Engineering and Technology", created.getFunder());

        // Cross-institution mutations blocked for BUET rep
        assertEquals(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> scholarshipService.updateScholarship(55L, req)).getStatus());
        assertEquals(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> scholarshipService.setArchived(55L, true)).getStatus());

        // Own institution legacy scholarship succeeds
        Scholarship archivedOwn = scholarshipService.setArchived(56L, true);
        assertEquals(true, archivedOwn.isArchived());

        // Admin unrestricted
        when(userService.getCurrentUser()).thenReturn(admin);
        Scholarship archivedByAdmin = scholarshipService.setArchived(55L, true);
        assertEquals(true, archivedByAdmin.isArchived());
    }
}

package com.insightnest.program;

import com.insightnest.exception.ApiException;
import com.insightnest.program.dto.ProgramApplicationRequest;
import com.insightnest.program.dto.ProgramRequest;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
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
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProgramServiceTest {
    @Mock
    private ProgramRepository programRepository;
    @Mock
    private ProgramApplicationRepository programApplicationRepository;
    @Mock
    private UniversityRepository universityRepository;
    @Mock
    private UserService userService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private ProgramService programService;

    private User learner() {
        User user = new User();
        user.setFullName("Learner");
        user.setEmail("learner@test.com");
        user.setRoles(Set.of(Role.LEARNER));
        return user;
    }

    private ProgramApplicationRequest applicationRequest() {
        ProgramApplicationRequest request = new ProgramApplicationRequest();
        request.setEducationSummary("BSc in CSE");
        request.setStatementOfPurpose("I want to study here.");
        return request;
    }

    @Test
    void applyRejectsNonLearner() {
        User faculty = new User();
        faculty.setRoles(Set.of(Role.FACULTY));
        when(userService.getCurrentUser()).thenReturn(faculty);

        ApiException ex = assertThrows(ApiException.class,
                () -> programService.applyToProgram(1L, applicationRequest()));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void applyRejectsPastDeadline() {
        when(userService.getCurrentUser()).thenReturn(learner());
        Program program = new Program();
        program.setName("CSE");
        program.setApplicationDeadline(LocalDate.now().minusDays(1));
        when(programRepository.findById(1L)).thenReturn(Optional.of(program));

        ApiException ex = assertThrows(ApiException.class,
                () -> programService.applyToProgram(1L, applicationRequest()));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void applyRejectsDuplicateApplication() {
        User user = learner();
        when(userService.getCurrentUser()).thenReturn(user);
        Program program = new Program();
        program.setName("CSE");
        when(programRepository.findById(1L)).thenReturn(Optional.of(program));
        when(programApplicationRepository.existsByProgramAndLearner(program, user)).thenReturn(true);

        ApiException ex = assertThrows(ApiException.class,
                () -> programService.applyToProgram(1L, applicationRequest()));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void applySavesPendingApplication() {
        User user = learner();
        when(userService.getCurrentUser()).thenReturn(user);
        Program program = new Program();
        program.setName("CSE");
        program.setApplicationDeadline(LocalDate.now().plusDays(10));
        when(programRepository.findById(1L)).thenReturn(Optional.of(program));
        when(programApplicationRepository.existsByProgramAndLearner(program, user)).thenReturn(false);
        when(programApplicationRepository.save(any(ProgramApplication.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ProgramApplication application = programService.applyToProgram(1L, applicationRequest());

        assertNotNull(application);
        assertEquals(ProgramApplicationStatus.PENDING, application.getStatus());
        assertEquals(program, application.getProgram());
        assertEquals(user, application.getLearner());
    }

    @Test
    void universityRepCanOnlyMutateProgramsForBoundInstitutionWhileAdminIsUnrestricted() {
        University buet = new University();
        ReflectionTestUtils.setField(buet, "id", 10L);
        buet.setName("Bangladesh University of Engineering and Technology");

        University tum = new University();
        ReflectionTestUtils.setField(tum, "id", 20L);
        tum.setName("Technical University of Munich");

        User buetRep = new User();
        ReflectionTestUtils.setField(buetRep, "id", 31L);
        buetRep.setRoles(Set.of(Role.UNIVERSITY_REP));
        buetRep.setRepresentedUniversity(buet);

        User admin = new User();
        ReflectionTestUtils.setField(admin, "id", 1L);
        admin.setRoles(Set.of(Role.ADMIN));

        Program tumProgram = new Program();
        ReflectionTestUtils.setField(tumProgram, "id", 200L);
        tumProgram.setName("MSc Informatics");
        tumProgram.setUniversity(tum);

        ProgramRequest tumReq = new ProgramRequest();
        tumReq.setName("MSc Robotics");
        tumReq.setUniversityId(20L);

        when(userService.getCurrentUser()).thenReturn(buetRep);
        when(universityRepository.findById(20L)).thenReturn(Optional.of(tum));
        when(programRepository.findById(200L)).thenReturn(Optional.of(tumProgram));

        assertEquals(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> programService.createProgram(tumReq)).getStatus());
        assertEquals(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> programService.updateProgram(200L, tumReq)).getStatus());
        assertEquals(HttpStatus.FORBIDDEN,
                assertThrows(ApiException.class, () -> programService.setArchived(200L, true)).getStatus());

        // Own institution succeeds for BUET rep
        ProgramRequest buetReq = new ProgramRequest();
        buetReq.setName("MSc Hydrological Systems");
        buetReq.setUniversityId(10L);
        when(universityRepository.findById(10L)).thenReturn(Optional.of(buet));
        when(programRepository.save(any(Program.class))).thenAnswer(inv -> inv.getArgument(0));
        Program createdByRep = programService.createProgram(buetReq);
        assertEquals("MSc Hydrological Systems", createdByRep.getName());
        assertEquals(buet, createdByRep.getUniversity());

        // Admin remains unrestricted for any university
        when(userService.getCurrentUser()).thenReturn(admin);
        Program createdByAdmin = programService.createProgram(tumReq);
        assertEquals("MSc Robotics", createdByAdmin.getName());
        assertEquals(tum, createdByAdmin.getUniversity());
    }
}

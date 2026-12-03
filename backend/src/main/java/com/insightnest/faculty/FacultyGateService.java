package com.insightnest.faculty;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.CandidateReadinessDto;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.MarkMaterialReadRequest;
import com.insightnest.faculty.dto.MissingMaterialDto;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class FacultyGateService {

    private final FacultyMaterialRepository materialRepository;
    private final FacultyMaterialReadRepository readRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;
    private final FacultyInterviewSessionRepository interviewSessionRepository;

    public FacultyGateService(FacultyMaterialRepository materialRepository,
                              FacultyMaterialReadRepository readRepository,
                              UserRepository userRepository,
                              UserService userService,
                              ApplicationEventPublisher eventPublisher) {
        this(materialRepository, readRepository, userRepository, userService, eventPublisher, null);
    }

    @Autowired
    public FacultyGateService(FacultyMaterialRepository materialRepository,
                              FacultyMaterialReadRepository readRepository,
                              UserRepository userRepository,
                              UserService userService,
                              ApplicationEventPublisher eventPublisher,
                              FacultyInterviewSessionRepository interviewSessionRepository) {
        this.materialRepository = materialRepository;
        this.readRepository = readRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
        this.interviewSessionRepository = interviewSessionRepository;
    }

    /**
     * ADMIN, FACULTY, FUNDER, and UNIVERSITY_REP accounts bypass undergraduate prerequisite reading gates
     * so grantmakers, admissions reps, and peer PIs can contact faculty directly.
     */
    public boolean isExemptFromGate(User sender) {
        if (sender == null || sender.getRoles() == null) {
            return false;
        }
        Set<Role> roles = sender.getRoles();
        return roles.contains(Role.ADMIN)
                || roles.contains(Role.FACULTY)
                || roles.contains(Role.FUNDER)
                || roles.contains(Role.UNIVERSITY_REP);
    }

    @Transactional(readOnly = true)
    public User resolveActiveFaculty(Long facultyId) {
        User user = userRepository.findById(facultyId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty member not found"));
        if (!user.isEnabledFlag() || user.isSuspended() || !user.getRoles().contains(Role.FACULTY)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Faculty member not found");
        }
        return user;
    }

    @Transactional(readOnly = true)
    public GateStatusResponse checkGate(User reader, User faculty) {
        List<FacultyMaterial> required = materialRepository
                .findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(faculty);

        if (required.isEmpty()) {
            return new GateStatusResponse(
                    faculty.getId(),
                    faculty.getFullName(),
                    0,
                    0,
                    true,
                    List.of()
            );
        }

        if (reader == null) {
            List<MissingMaterialDto> missing = required.stream()
                    .map(MissingMaterialDto::from)
                    .toList();
            return new GateStatusResponse(
                    faculty.getId(),
                    faculty.getFullName(),
                    required.size(),
                    0,
                    false,
                    missing
            );
        }

        boolean exempt = isExemptFromGate(reader)
                || (reader.getId() != null && faculty.getId() != null && reader.getId().equals(faculty.getId()));
        if (exempt) {
            return new GateStatusResponse(
                    faculty.getId(),
                    faculty.getFullName(),
                    required.size(),
                    required.size(),
                    true,
                    List.of()
            );
        }

        Set<Long> readMaterialIds = readRepository.findByReaderAndMaterialFaculty(reader, faculty).stream()
                .map(r -> r.getMaterial().getId())
                .collect(Collectors.toSet());

        List<MissingMaterialDto> missing = required.stream()
                .filter(m -> !readMaterialIds.contains(m.getId()))
                .map(MissingMaterialDto::from)
                .toList();

        int readCount = required.size() - missing.size();
        boolean dmUnlocked = missing.isEmpty();

        return new GateStatusResponse(
                faculty.getId(),
                faculty.getFullName(),
                required.size(),
                readCount,
                dmUnlocked,
                missing
        );
    }

    @Transactional(readOnly = true)
    public CandidateReadinessDto buildCandidateReadiness(User candidate, User faculty, Long preferredSessionId) {
        if (candidate == null || faculty == null) {
            return null;
        }
        GateStatusResponse gate = checkGate(candidate, faculty);
        FacultyInterviewSession chosen = null;

        if (interviewSessionRepository != null) {
            if (preferredSessionId != null) {
                Optional<FacultyInterviewSession> specific = interviewSessionRepository.findById(preferredSessionId);
                if (specific.isPresent()) {
                    FacultyInterviewSession s = specific.get();
                    boolean sameCandidate = s.getCandidate() != null && candidate.getId() != null
                            && candidate.getId().equals(s.getCandidate().getId());
                    boolean sameFaculty = s.getFaculty() != null && faculty.getId() != null
                            && faculty.getId().equals(s.getFaculty().getId());
                    if (sameCandidate && sameFaculty) {
                        chosen = s;
                    }
                }
            }
            if (chosen == null) {
                List<FacultyInterviewSession> sessions = interviewSessionRepository
                        .findByCandidateAndFacultyOrderByCreatedAtDesc(candidate, faculty);
                chosen = sessions.stream()
                        .filter(s -> s.getStatus() == InterviewSessionStatus.COMPLETED && s.getOverallScore() != null)
                        .max(Comparator.comparingInt(FacultyInterviewSession::getOverallScore))
                        .orElse(sessions.isEmpty() ? null : sessions.get(0));
            }
        }

        return new CandidateReadinessDto(
                gate.readCount(),
                gate.requiredCount(),
                gate.dmUnlocked(),
                chosen != null ? chosen.getOverallScore() : null,
                chosen != null ? chosen.getLiteratureScore() : null,
                chosen != null ? chosen.getTechnicalScore() : null,
                chosen != null ? chosen.getAlignmentScore() : null,
                chosen != null ? chosen.getReadinessBrief() : null,
                chosen != null ? chosen.getId() : null
        );
    }

    @Transactional(readOnly = true)
    public GateStatusResponse getGateStatusForCurrentUser(Long facultyId) {
        User me = userService.getCurrentUser();
        User faculty = resolveActiveFaculty(facultyId);
        return checkGate(me, faculty);
    }

    @Transactional
    public GateStatusResponse markMaterialRead(Long materialId, MarkMaterialReadRequest request) {
        User me = userService.getCurrentUser();
        FacultyMaterial material = materialRepository.findById(materialId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty material not found"));

        String note = request != null && request.getReflectionNote() != null
                ? request.getReflectionNote().trim()
                : null;
        if (note != null && note.isEmpty()) {
            note = null;
        }

        Optional<FacultyMaterialRead> existing = readRepository.findByMaterialAndReader(material, me);
        if (existing.isPresent()) {
            FacultyMaterialRead record = existing.get();
            if (note != null) {
                record.setReflectionNote(note);
                readRepository.save(record);
            }
        } else {
            FacultyMaterialRead record = new FacultyMaterialRead();
            record.setMaterial(material);
            record.setReader(me);
            record.setReflectionNote(note);
            record.setReadAt(Instant.now());
            readRepository.save(record);
            eventPublisher.publishEvent(new AuditEvent(
                    me,
                    "FACULTY_MATERIAL_READ",
                    "FacultyMaterial",
                    material.getId(),
                    material.getTitle()
            ));
        }

        return checkGate(me, material.getFaculty());
    }
}

package com.insightnest.faculty;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.MarkMaterialReadRequest;
import com.insightnest.faculty.dto.MissingMaterialDto;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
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

    public FacultyGateService(FacultyMaterialRepository materialRepository,
                              FacultyMaterialReadRepository readRepository,
                              UserRepository userRepository,
                              UserService userService,
                              ApplicationEventPublisher eventPublisher) {
        this.materialRepository = materialRepository;
        this.readRepository = readRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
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

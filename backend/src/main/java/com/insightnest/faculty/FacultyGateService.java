package com.insightnest.faculty;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.CandidateReadinessDto;
import com.insightnest.faculty.dto.FacultyInboxPriorityDto;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.MarkMaterialReadRequest;
import com.insightnest.faculty.dto.MissingMaterialDto;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class FacultyGateService {

    private static final int MIN_VIVA_SCORE_FOR_PRIORITY = 45;
    private static final Pattern WORD_TOKEN = Pattern.compile("[a-z0-9+\\-#.]{2,}");
    private static final Set<String> GENERIC_NEED_STOPWORDS = Set.of(
            "and", "for", "with", "the", "from", "into", "under", "over", "using", "based", "open",
            "research", "science", "academic", "department", "professor", "university", "students",
            "accepting", "fall", "spring", "scholars", "graduate", "doctoral", "group", "laboratory"
    );

    private final FacultyMaterialRepository materialRepository;
    private final FacultyMaterialReadRepository readRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;
    private final FacultyInterviewSessionRepository interviewSessionRepository;
    private final FacultyInterviewTurnRepository interviewTurnRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final UserProfileRepository userProfileRepository;
    private final ResearchProjectRepository researchProjectRepository;

    public FacultyGateService(FacultyMaterialRepository materialRepository,
                              FacultyMaterialReadRepository readRepository,
                              UserRepository userRepository,
                              UserService userService,
                              ApplicationEventPublisher eventPublisher) {
        this(materialRepository, readRepository, userRepository, userService, eventPublisher,
                null, null, null, null, null, null);
    }

    public FacultyGateService(FacultyMaterialRepository materialRepository,
                              FacultyMaterialReadRepository readRepository,
                              UserRepository userRepository,
                              UserService userService,
                              ApplicationEventPublisher eventPublisher,
                              FacultyInterviewSessionRepository interviewSessionRepository) {
        this(materialRepository, readRepository, userRepository, userService, eventPublisher,
                interviewSessionRepository, null, null, null, null, null);
    }

    @Autowired
    public FacultyGateService(FacultyMaterialRepository materialRepository,
                              FacultyMaterialReadRepository readRepository,
                              UserRepository userRepository,
                              UserService userService,
                              ApplicationEventPublisher eventPublisher,
                              FacultyInterviewSessionRepository interviewSessionRepository,
                              FacultyInterviewTurnRepository interviewTurnRepository,
                              FacultyProfileRepository facultyProfileRepository,
                              LearnerProfileRepository learnerProfileRepository,
                              UserProfileRepository userProfileRepository,
                              ResearchProjectRepository researchProjectRepository) {
        this.materialRepository = materialRepository;
        this.readRepository = readRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
        this.interviewSessionRepository = interviewSessionRepository;
        this.interviewTurnRepository = interviewTurnRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.userProfileRepository = userProfileRepository;
        this.researchProjectRepository = researchProjectRepository;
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

        List<FacultyMaterialRead> reads = readRepository.findByReaderAndMaterialFaculty(reader, faculty);
        Set<Long> readMaterialIds = (reads == null ? List.<FacultyMaterialRead>of() : reads).stream()
                .filter(FacultyMaterialRead::isReviewVerified)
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
        FacultyInterviewSession chosen = resolveBestInterviewSession(candidate, faculty, preferredSessionId, false);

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

    /**
     * Computes the Faculty-Private Priority Tag for a candidate relative to {@code faculty}.
     * STRICT PRIVACY INVARIANT: returns {@code null} immediately unless {@code viewer.id == faculty.id}
     * and {@code viewer} holds {@link Role#FACULTY}.
     */
    @Transactional(readOnly = true)
    public FacultyInboxPriorityDto buildFacultyInboxPriority(User candidate,
                                                             User faculty,
                                                             User viewer,
                                                             Long preferredSessionId) {
        if (viewer == null
                || faculty == null
                || viewer.getId() == null
                || faculty.getId() == null
                || !viewer.getId().equals(faculty.getId())
                || viewer.getRoles() == null
                || !viewer.getRoles().contains(Role.FACULTY)) {
            return null;
        }
        if (candidate == null || (candidate.getId() != null && candidate.getId().equals(faculty.getId()))) {
            return null;
        }

        List<FacultyMaterial> requiredMaterials = materialRepository
                .findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(faculty);
        if (requiredMaterials == null) {
            requiredMaterials = List.of();
        }
        int requiredCount = requiredMaterials.size();

        List<FacultyMaterialRead> rawReads = readRepository.findByReaderAndMaterialFaculty(candidate, faculty);
        List<FacultyMaterialRead> verifiedReads = (rawReads == null ? List.<FacultyMaterialRead>of() : rawReads)
                .stream()
                .filter(FacultyMaterialRead::isReviewVerified)
                .toList();

        Set<Long> verifiedMaterialIds = verifiedReads.stream()
                .filter(r -> r.getMaterial() != null && r.getMaterial().getId() != null)
                .map(r -> r.getMaterial().getId())
                .collect(Collectors.toSet());

        int verifiedRequiredReadCount = (int) requiredMaterials.stream()
                .filter(m -> m.getId() != null && verifiedMaterialIds.contains(m.getId()))
                .count();

        GateStatusResponse gate = checkGate(candidate, faculty);
        boolean readingsCompleted = requiredCount > 0
                ? (gate.dmUnlocked() && verifiedRequiredReadCount >= requiredCount && verifiedRequiredReadCount > 0)
                : !verifiedReads.isEmpty();

        FacultyInterviewSession qualifiedViva = resolveBestInterviewSession(candidate, faculty, preferredSessionId, true);
        boolean priorityQualified = readingsCompleted && qualifiedViva != null;

        int reflectionCount = (int) verifiedReads.stream()
                .filter(r -> r.getReflectionNote() != null && !r.getReflectionNote().isBlank())
                .count();

        if (!priorityQualified) {
            Integer vivaScore = qualifiedViva != null ? qualifiedViva.getOverallScore() : null;
            String summary;
            if (readingsCompleted) {
                summary = "Completed " + (requiredCount > 0 ? verifiedRequiredReadCount + "/" + requiredCount : verifiedReads.size())
                        + " verified paper reviews; AI Viva screening not yet completed.";
            } else if (qualifiedViva != null) {
                int remaining = Math.max(1, requiredCount - verifiedRequiredReadCount);
                summary = "Completed AI Viva (" + vivaScore + "/100); " + remaining
                        + " required paper review" + (remaining == 1 ? "" : "s") + " still pending.";
            } else {
                summary = "Prerequisite paper reviews (" + verifiedRequiredReadCount + "/" + requiredCount
                        + ") and AI Viva not yet completed.";
            }

            return new FacultyInboxPriorityDto(
                    false,
                    0,
                    null,
                    verifiedRequiredReadCount,
                    requiredCount,
                    reflectionCount,
                    vivaScore,
                    qualifiedViva != null ? qualifiedViva.getLiteratureScore() : null,
                    qualifiedViva != null ? qualifiedViva.getTechnicalScore() : null,
                    qualifiedViva != null ? qualifiedViva.getAlignmentScore() : null,
                    qualifiedViva != null ? qualifiedViva.getId() : null,
                    qualifiedViva != null ? qualifiedViva.getCompletedAt() : null,
                    List.of(),
                    summary
            );
        }

        int vivaScore = qualifiedViva.getOverallScore();
        int avgComprehension = (int) Math.round(verifiedReads.stream()
                .mapToInt(r -> r.getComprehensionScore() != null ? r.getComprehensionScore() : 82)
                .average()
                .orElse(82.0));

        List<String> matchedNeeds = computeMatchedFacultyNeeds(candidate, faculty, qualifiedViva, verifiedReads);
        int needComponent = Math.min(100, 65 + matchedNeeds.size() * 9);
        int priorityScore = clamp(
                (int) Math.round(vivaScore * 0.55 + avgComprehension * 0.35 + needComponent * 0.10),
                50,
                100
        );

        String badgeLabel = "Priority · Verified Reviews + Viva (" + vivaScore + "/100)";
        String readRatioLabel = requiredCount > 0
                ? verifiedRequiredReadCount + "/" + requiredCount
                : String.valueOf(verifiedReads.size());
        String taskSummary = "Verified " + readRatioLabel + " DOI paper reviews (avg "
                + avgComprehension + "/100) and completed AI Viva (" + vivaScore + "/100).";

        return new FacultyInboxPriorityDto(
                true,
                priorityScore,
                badgeLabel,
                requiredCount > 0 ? verifiedRequiredReadCount : verifiedReads.size(),
                requiredCount,
                reflectionCount,
                vivaScore,
                qualifiedViva.getLiteratureScore(),
                qualifiedViva.getTechnicalScore(),
                qualifiedViva.getAlignmentScore(),
                qualifiedViva.getId(),
                qualifiedViva.getCompletedAt(),
                matchedNeeds,
                taskSummary
        );
    }

    private FacultyInterviewSession resolveBestInterviewSession(User candidate,
                                                                User faculty,
                                                                Long preferredSessionId,
                                                                boolean requirePriorityThreshold) {
        if (interviewSessionRepository == null) {
            return null;
        }
        FacultyInterviewSession preferred = null;
        if (preferredSessionId != null) {
            Optional<FacultyInterviewSession> specific = interviewSessionRepository.findById(preferredSessionId);
            if (specific.isPresent()) {
                FacultyInterviewSession s = specific.get();
                boolean sameCandidate = s.getCandidate() != null && candidate.getId() != null
                        && candidate.getId().equals(s.getCandidate().getId());
                boolean sameFaculty = s.getFaculty() != null && faculty.getId() != null
                        && faculty.getId().equals(s.getFaculty().getId());
                if (sameCandidate && sameFaculty) {
                    if (!requirePriorityThreshold || isPriorityEligibleSession(s)) {
                        preferred = s;
                    }
                }
            }
        }

        List<FacultyInterviewSession> sessions = interviewSessionRepository
                .findByCandidateAndFacultyOrderByCreatedAtDesc(candidate, faculty);
        if (sessions == null) {
            sessions = List.of();
        }

        if (requirePriorityThreshold) {
            Optional<FacultyInterviewSession> bestCompleted = sessions.stream()
                    .filter(this::isPriorityEligibleSession)
                    .max(Comparator.comparingInt(FacultyInterviewSession::getOverallScore));
            if (preferred != null && isPriorityEligibleSession(preferred)) {
                if (bestCompleted.isPresent() && bestCompleted.get().getOverallScore() > preferred.getOverallScore()) {
                    return bestCompleted.get();
                }
                return preferred;
            }
            return bestCompleted.orElse(null);
        }

        if (preferred != null) {
            return preferred;
        }
        return sessions.stream()
                .filter(s -> s.getStatus() == InterviewSessionStatus.COMPLETED && s.getOverallScore() != null)
                .max(Comparator.comparingInt(FacultyInterviewSession::getOverallScore))
                .orElse(sessions.isEmpty() ? null : sessions.get(0));
    }

    private boolean isPriorityEligibleSession(FacultyInterviewSession session) {
        return session != null
                && session.getStatus() == InterviewSessionStatus.COMPLETED
                && session.getOverallScore() != null
                && session.getOverallScore() >= MIN_VIVA_SCORE_FOR_PRIORITY;
    }

    private List<String> computeMatchedFacultyNeeds(User candidate,
                                                    User faculty,
                                                    FacultyInterviewSession viva,
                                                    List<FacultyMaterialRead> verifiedReads) {
        StringBuilder candidateCorpus = new StringBuilder();
        for (FacultyMaterialRead read : verifiedReads) {
            appendText(candidateCorpus, read.getReflectionNote());
        }
        appendText(candidateCorpus, viva.getTopicFocus());
        appendText(candidateCorpus, viva.getReadinessBrief());
        appendText(candidateCorpus, viva.getFeedbackSummary());

        if (interviewTurnRepository != null) {
            List<FacultyInterviewTurn> turns = interviewTurnRepository.findBySessionOrderByTurnIndexAsc(viva);
            if (turns != null) {
                for (FacultyInterviewTurn turn : turns) {
                    if (turn.getSpeaker() == InterviewSpeaker.CANDIDATE) {
                        appendText(candidateCorpus, turn.getMessage());
                    }
                }
            }
        }

        if (learnerProfileRepository != null) {
            learnerProfileRepository.findByUser(candidate).ifPresent(lp -> {
                appendText(candidateCorpus, lp.getProjects());
                appendText(candidateCorpus, lp.getPublications());
                appendText(candidateCorpus, lp.getBio());
                appendText(candidateCorpus, lp.getEducationHistory());
            });
        }

        String lowerCandidate = candidateCorpus.toString().toLowerCase(Locale.ROOT);
        Set<String> candidateTokens = extractTokens(lowerCandidate);

        List<String> structuredNeedPhrases = new ArrayList<>();
        StringBuilder rawFacultyNeeds = new StringBuilder();

        if (facultyProfileRepository != null) {
            facultyProfileRepository.findByUser(faculty).ifPresent(fp -> {
                collectCommaPhrases(structuredNeedPhrases, fp.getExpertise());
                collectCommaPhrases(structuredNeedPhrases, fp.getResearchInterests());
                appendText(rawFacultyNeeds, fp.getExpertise());
                appendText(rawFacultyNeeds, fp.getResearchInterests());
            });
        }
        if (userProfileRepository != null) {
            userProfileRepository.findByUser(faculty).ifPresent(up -> {
                collectCommaPhrases(structuredNeedPhrases, up.getIntakeNote());
                appendText(rawFacultyNeeds, up.getIntakeNote());
            });
        }
        if (researchProjectRepository != null) {
            List<ResearchProject> projects = researchProjectRepository.findByCreatedBy(faculty);
            if (projects != null) {
                for (ResearchProject p : projects) {
                    if (p.getStatus() == ResearchProjectStatus.ARCHIVED) continue;
                    collectCommaPhrases(structuredNeedPhrases, p.getRequiredSkills());
                    collectCommaPhrases(structuredNeedPhrases, p.getTags());
                    appendText(rawFacultyNeeds, p.getRequiredSkills());
                    appendText(rawFacultyNeeds, p.getTags());
                    appendText(rawFacultyNeeds, p.getTitle());
                }
            }
        }

        Set<String> matched = new LinkedHashSet<>();
        for (String phrase : structuredNeedPhrases) {
            if (matched.size() >= 6) break;
            String clean = phrase.trim().replace("—", "-");
            if (clean.length() < 2 || clean.length() > 42) continue;
            String lowerPhrase = clean.toLowerCase(Locale.ROOT);
            Set<String> phraseTokens = extractTokens(lowerPhrase);
            boolean hit = lowerCandidate.contains(lowerPhrase)
                    || (!phraseTokens.isEmpty() && phraseTokens.stream().anyMatch(candidateTokens::contains));
            if (hit) {
                matched.add(clean);
            }
        }

        if (matched.size() < 4) {
            for (String token : extractTokens(rawFacultyNeeds.toString())) {
                if (matched.size() >= 6) break;
                if (token.length() >= 4 && candidateTokens.contains(token)) {
                    String capitalized = Character.toUpperCase(token.charAt(0)) + token.substring(1);
                    boolean duplicate = matched.stream()
                            .anyMatch(existing -> existing.toLowerCase(Locale.ROOT).contains(token));
                    if (!duplicate) {
                        matched.add(capitalized);
                    }
                }
            }
        }

        return new ArrayList<>(matched);
    }

    private void collectCommaPhrases(List<String> target, String raw) {
        if (raw == null || raw.isBlank()) return;
        for (String part : raw.split("[,;|•\\r\\n]+")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty() && trimmed.split("\\s+").length <= 5) {
                target.add(trimmed);
            }
        }
    }

    private Set<String> extractTokens(String text) {
        if (text == null || text.isBlank()) return Set.of();
        Set<String> out = new LinkedHashSet<>();
        Matcher m = WORD_TOKEN.matcher(text.toLowerCase(Locale.ROOT));
        while (m.find()) {
            String tok = m.group().replaceAll("^[.\\-]+|[.\\-]+$", "");
            if (tok.length() >= 3 && !GENERIC_NEED_STOPWORDS.contains(tok)) {
                out.add(tok);
            }
        }
        return out;
    }

    private void appendText(StringBuilder sb, String value) {
        if (value != null && !value.isBlank()) {
            sb.append(' ').append(value);
        }
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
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

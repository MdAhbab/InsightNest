package com.insightnest.publishing;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.exception.ApiException;
import com.insightnest.publishing.dto.CreateSubmissionPlanRequest;
import com.insightnest.publishing.dto.PlanChecklistItemDto;
import com.insightnest.publishing.dto.PlanMilestoneDto;
import com.insightnest.publishing.dto.SubmissionPlanDto;
import com.insightnest.publishing.dto.UpdateSubmissionPlanRequest;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

@Service
public class SubmissionPlanService {

    private final SubmissionPlanRepository planRepository;
    private final AcademicVenueRepository venueRepository;
    private final UserService userService;
    private final ObjectMapper objectMapper;

    public SubmissionPlanService(
            SubmissionPlanRepository planRepository,
            AcademicVenueRepository venueRepository,
            UserService userService,
            ObjectMapper objectMapper
    ) {
        this.planRepository = planRepository;
        this.venueRepository = venueRepository;
        this.userService = userService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public SubmissionPlanDto createPlan(CreateSubmissionPlanRequest req) {
        User currentUser = userService.getCurrentUser();
        if (req == null || req.manuscriptTitle() == null || req.manuscriptTitle().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Manuscript title is required");
        }

        AcademicVenue venue = null;
        if (req.venueId() != null) {
            venue = venueRepository.findById(req.venueId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Academic venue not found"));
        }

        String venueName = venue != null
                ? venue.getName()
                : (req.venueName() != null && !req.venueName().isBlank() ? req.venueName().trim() : "Target Academic Venue");
        VenueType venueType = venue != null
                ? venue.getVenueType()
                : (req.venueType() != null ? req.venueType() : VenueType.JOURNAL);

        LocalDate today = LocalDate.now();
        LocalDate targetDeadline = req.targetDeadline() != null
                ? req.targetDeadline()
                : (venue != null && venue.getNextDeadline() != null && !venue.getNextDeadline().isBefore(today)
                        ? venue.getNextDeadline()
                        : today.plusDays(90));

        List<PlanMilestoneDto> milestones = generateBackwardMilestones(today, targetDeadline, venue, venueType);
        List<PlanChecklistItemDto> checklist = generateChecklist(venue, venueType);

        SubmissionPlan plan = new SubmissionPlan();
        plan.setUser(currentUser);
        plan.setVenue(venue);
        plan.setVenueName(venueName);
        plan.setVenueType(venueType);
        plan.setManuscriptTitle(req.manuscriptTitle().trim());
        plan.setAbstractText(req.abstractText() == null ? "" : req.abstractText().trim());
        plan.setTargetDeadline(targetDeadline);
        plan.setStatus(SubmissionPlanStatus.PLANNING);
        plan.setMilestonesJson(writeJson(milestones));
        plan.setChecklistJson(writeJson(checklist));
        plan.setFallbackVenueName(blankToNull(req.fallbackVenueName()));
        plan.setCoAuthors(blankToNull(req.coAuthors()));
        plan.setManuscriptUrl(blankToNull(req.manuscriptUrl()));
        plan.setRepositoryUrl(blankToNull(req.repositoryUrl()));
        plan.setNotes(blankToNull(req.notes()));

        SubmissionPlan saved = planRepository.save(plan);
        return toDto(saved);
    }

    @Transactional(readOnly = true)
    public List<SubmissionPlanDto> listMyPlans() {
        User currentUser = userService.getCurrentUser();
        return planRepository.findByUserOrderByTargetDeadlineAscCreatedAtDesc(currentUser).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public SubmissionPlanDto updatePlan(Long id, UpdateSubmissionPlanRequest req) {
        if (req == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Update payload is required");
        }
        User currentUser = userService.getCurrentUser();
        SubmissionPlan plan = loadOwnedPlan(id, currentUser);

        if (req.status() != null) {
            plan.setStatus(req.status());
        }
        if (req.manuscriptTitle() != null && !req.manuscriptTitle().isBlank()) {
            plan.setManuscriptTitle(req.manuscriptTitle().trim());
        }
        if (req.abstractText() != null) {
            plan.setAbstractText(req.abstractText().trim());
        }
        if (req.targetDeadline() != null) {
            plan.setTargetDeadline(req.targetDeadline());
        }
        if (req.milestones() != null) {
            plan.setMilestonesJson(writeJson(req.milestones()));
        }
        if (req.checklist() != null) {
            plan.setChecklistJson(writeJson(req.checklist()));
        }
        if (req.fallbackVenueName() != null) {
            plan.setFallbackVenueName(blankToNull(req.fallbackVenueName()));
        }
        if (req.coAuthors() != null) {
            plan.setCoAuthors(blankToNull(req.coAuthors()));
        }
        if (req.manuscriptUrl() != null) {
            plan.setManuscriptUrl(blankToNull(req.manuscriptUrl()));
        }
        if (req.repositoryUrl() != null) {
            plan.setRepositoryUrl(blankToNull(req.repositoryUrl()));
        }
        if (req.notes() != null) {
            plan.setNotes(blankToNull(req.notes()));
        }

        SubmissionPlan saved = planRepository.save(plan);
        return toDto(saved);
    }

    @Transactional
    public void deletePlan(Long id) {
        User currentUser = userService.getCurrentUser();
        SubmissionPlan plan = loadOwnedPlan(id, currentUser);
        planRepository.delete(plan);
    }

    /** Generates 7 backward-scheduled milestones from targetDeadline without placing dates before today. */
    public List<PlanMilestoneDto> generateBackwardMilestones(
            LocalDate today,
            LocalDate targetDeadline,
            AcademicVenue venue,
            VenueType venueType
    ) {
        long spanDays = Math.max(7, ChronoUnit.DAYS.between(today, targetDeadline));
        // Fraction of remaining span before deadline for each of the 7 milestones
        double[] offsetsFromEnd = {0.86, 0.68, 0.48, 0.30, 0.17, 0.08, 0.0};

        String formattingTip = venue != null && venue.getFormattingNotes() != null && !venue.getFormattingNotes().isBlank()
                ? venue.getFormattingNotes()
                : (venueType == VenueType.CONFERENCE
                        ? "Verify official conference LaTeX template, page cap, and strict double-blind anonymization."
                        : "Verify journal style template, structured abstract limits, figure DPI, and citation formatting.");

        String[][] templates = {
                {"m1", "SCOPE", "Novelty & Scope Lock",
                        "Confirm 3 core contributions against recent papers in this venue and lock section outline."},
                {"m2", "EXPERIMENTS", "Results Freeze",
                        "Finalize main experiments, ablations, error bars/confidence intervals, and all summary tables."},
                {"m3", "DRAFTING", "Full Draft",
                        "Complete Introduction, Related Work, Methodology, Results, Limitations, and Discussion sections."},
                {"m4", "REVIEW", "Co-author Review",
                        "Run internal peer critique with co-authors/advisors; verify claims match quantitative evidence."},
                {"m5", "FORMATTING", "Formatting & Anonymization", formattingTip},
                {"m6", "COMPLIANCE", "Ethics & Cover Letter",
                        "Finalize IRB/ethics statement, data/code availability links, CRediT roles, and editor cover letter."},
                {"m7", "SUBMISSION", "Final Submission",
                        "Upload camera-clean PDF & supplementary artifacts at least 12 hours before portal close."}
        };

        List<PlanMilestoneDto> milestones = new ArrayList<>(7);
        LocalDate previous = today;
        for (int i = 0; i < templates.length; i++) {
            long daysBefore = Math.round(spanDays * offsetsFromEnd[i]);
            LocalDate due = targetDeadline.minusDays(daysBefore);
            if (due.isBefore(previous)) {
                due = previous;
            }
            if (due.isAfter(targetDeadline)) {
                due = targetDeadline;
            }
            previous = due;
            milestones.add(new PlanMilestoneDto(
                    templates[i][0],
                    templates[i][1],
                    templates[i][2],
                    due.toString(),
                    false,
                    templates[i][3]
            ));
        }
        return milestones;
    }

    public List<PlanChecklistItemDto> generateChecklist(AcademicVenue venue, VenueType venueType) {
        List<PlanChecklistItemDto> items = new ArrayList<>();
        items.add(new PlanChecklistItemDto("c1", "Abstract clearly states gap, method, headline quantitative finding, and impact", false));
        items.add(new PlanChecklistItemDto("c2", venueType == VenueType.CONFERENCE
                ? "Double-blind anonymization checked (author names, acknowledgements, repo URLs, PDF metadata)"
                : "Title page, author ORCIDs, affiliations, and CRediT author contributions verified", false));
        items.add(new PlanChecklistItemDto("c3", "Manuscript adheres strictly to page/word limit and venue LaTeX/Word template", false));
        items.add(new PlanChecklistItemDto("c4", "All figures are vector/300-DPI, colorblind-safe, and readable at print scale", false));
        items.add(new PlanChecklistItemDto("c5", "References verified for accuracy, recency, and working DOIs", false));
        items.add(new PlanChecklistItemDto("c6", "Code, dataset, and reproducibility artifacts packaged with clear README/DOI", false));
        items.add(new PlanChecklistItemDto("c7", "Ethics, IRB/consent, funding, and conflict-of-interest disclosures completed", false));
        items.add(new PlanChecklistItemDto("c8", venue != null && venue.isOpenAccess()
                ? "Open-access APC / institutional agreement / fee waiver eligibility confirmed"
                : "Cover letter tailored to Editor-in-Chief / Area Chair explaining venue scope fit", false));
        return items;
    }

    private SubmissionPlan loadOwnedPlan(Long id, User currentUser) {
        SubmissionPlan plan = planRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Submission plan not found"));
        if (plan.getUser() == null || !plan.getUser().getId().equals(currentUser.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only modify your own submission plans");
        }
        return plan;
    }

    private SubmissionPlanDto toDto(SubmissionPlan plan) {
        List<PlanMilestoneDto> milestones = readList(plan.getMilestonesJson(), new TypeReference<>() {});
        List<PlanChecklistItemDto> checklist = readList(plan.getChecklistJson(), new TypeReference<>() {});
        int completed = (int) milestones.stream().filter(PlanMilestoneDto::completed).count();
        int total = milestones.size();
        int progressPct = total == 0 ? 0 : (int) Math.round((completed * 100.0) / total);
        long daysRemaining = plan.getTargetDeadline() == null
                ? 0
                : ChronoUnit.DAYS.between(LocalDate.now(), plan.getTargetDeadline());

        return new SubmissionPlanDto(
                plan.getId(),
                plan.getVenue() != null ? plan.getVenue().getId() : null,
                plan.getVenueName(),
                plan.getVenueType(),
                plan.getManuscriptTitle(),
                plan.getAbstractText(),
                plan.getTargetDeadline(),
                daysRemaining,
                plan.getStatus(),
                completed,
                total,
                progressPct,
                milestones,
                checklist,
                plan.getCreatedAt(),
                plan.getUpdatedAt(),
                plan.getFallbackVenueName(),
                plan.getCoAuthors(),
                plan.getManuscriptUrl(),
                plan.getRepositoryUrl(),
                plan.getNotes()
        );
    }

    private static String blankToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to serialize plan schedule");
        }
    }

    private <T> List<T> readList(String json, TypeReference<List<T>> typeRef) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, typeRef);
        } catch (Exception e) {
            return List.of();
        }
    }
}

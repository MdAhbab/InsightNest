package com.insightnest.agent;

import com.insightnest.agent.dto.CitationItem;
import com.insightnest.agent.dto.CounsellorRequest;
import com.insightnest.agent.dto.CounsellorResponse;
import com.insightnest.agent.dto.DigestItem;
import com.insightnest.agent.dto.DigestResponse;
import com.insightnest.agent.dto.LibrarianRequest;
import com.insightnest.agent.dto.LibrarianResponse;
import com.insightnest.agent.dto.LibrarianSourceItem;
import com.insightnest.agent.dto.MatchmakerItem;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.ProfileService;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.publishing.SubmissionPlan;
import com.insightnest.publishing.SubmissionPlanRepository;
import com.insightnest.publishing.SubmissionPlanStatus;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.research.dto.ResearchProjectResponse;
import com.insightnest.resource.LibraryResource;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.saved.SavedItemType;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import com.insightnest.webinar.Webinar;
import com.insightnest.webinar.WebinarRegistration;
import com.insightnest.webinar.WebinarRegistrationRepository;
import com.insightnest.webinar.WebinarRegistrationStatus;
import com.insightnest.webinar.WebinarRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class HeuristicBrain implements AgentBrain {

    private static final Set<String> PRESERVED_TWO_CHAR_TOKENS = Set.of(
            "ai", "ml", "uk", "us", "eu", "cs", "ee", "me", "ce", "it",
            "ms", "ma", "ba", "bs", "cv", "rl", "dl", "ir", "qa", "se",
            "ca", "de", "au", "jp", "sg", "bd", "nz", "ch", "nl", "pi", "oa"
    );

    private final ProgramRepository programRepository;
    private final ScholarshipRepository scholarshipRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final LibraryResourceRepository resourceRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final SavedItemRepository savedItemRepository;
    private final WebinarRegistrationRepository webinarRegistrationRepository;
    private final SubmissionPlanRepository submissionPlanRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final WebinarRepository webinarRepository;
    private final AcademicVenueRepository academicVenueRepository;
    private final ProfileService profileService;
    private final UserService userService;

    public HeuristicBrain(ProgramRepository programRepository,
                          ScholarshipRepository scholarshipRepository,
                          ResearchProjectRepository researchProjectRepository,
                          LibraryResourceRepository resourceRepository,
                          LearnerProfileRepository learnerProfileRepository,
                          SavedItemRepository savedItemRepository,
                          WebinarRegistrationRepository webinarRegistrationRepository,
                          SubmissionPlanRepository submissionPlanRepository) {
        this(programRepository, scholarshipRepository, researchProjectRepository, resourceRepository,
                learnerProfileRepository, savedItemRepository, webinarRegistrationRepository,
                submissionPlanRepository, null, null, null, null, null, null);
    }

    @Autowired
    public HeuristicBrain(ProgramRepository programRepository,
                          ScholarshipRepository scholarshipRepository,
                          ResearchProjectRepository researchProjectRepository,
                          LibraryResourceRepository resourceRepository,
                          LearnerProfileRepository learnerProfileRepository,
                          SavedItemRepository savedItemRepository,
                          WebinarRegistrationRepository webinarRegistrationRepository,
                          SubmissionPlanRepository submissionPlanRepository,
                          FacultyProfileRepository facultyProfileRepository,
                          FundingCampaignRepository fundingCampaignRepository,
                          WebinarRepository webinarRepository,
                          AcademicVenueRepository academicVenueRepository,
                          ProfileService profileService,
                          UserService userService) {
        this.programRepository = programRepository;
        this.scholarshipRepository = scholarshipRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.resourceRepository = resourceRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.savedItemRepository = savedItemRepository;
        this.webinarRegistrationRepository = webinarRegistrationRepository;
        this.submissionPlanRepository = submissionPlanRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.webinarRepository = webinarRepository;
        this.academicVenueRepository = academicVenueRepository;
        this.profileService = profileService;
        this.userService = userService;
    }

    @Override
    public CounsellorResponse counsel(CounsellorRequest request) {
        Set<String> queryTokens = tokenize(request.getMessage());
        Set<String> profileTokens = loadCurrentUserTokens();
        List<CitationItem> citations = new ArrayList<>();

        // Match programs (explicit query weight 3x, optional learner profile bonus 1x)
        List<Program> programs = programRepository.findAll();
        programs.stream()
                .filter(p -> !p.isArchived())
                .map(p -> {
                    Set<String> itemTokens = tokenize(
                            p.getName() + " " + nullStr(p.getType()) + " " + nullStr(p.getDepartment())
                                    + " " + (p.getUniversity() != null ? nullStr(p.getUniversity().getName()) + " " + nullStr(p.getUniversity().getCountry()) : "")
                                    + " " + nullStr(p.getDescription()));
                    int qOverlap = overlap(queryTokens, itemTokens);
                    int pOverlap = qOverlap > 0 ? Math.min(2, overlap(profileTokens, itemTokens)) : 0;
                    return new ScoredItem<>(p, qOverlap * 3 + pOverlap);
                })
                .filter(s -> s.score > 0)
                .sorted(Comparator.comparingInt(ScoredItem<Program>::score).reversed())
                .limit(4)
                .forEach(s -> citations.add(new CitationItem("PROGRAM", s.item.getId(),
                        s.item.getName(),
                        s.item.getType() + (s.item.getUniversity() != null ? " · " + s.item.getUniversity().getName() : ""),
                        s.item.getApplicationDeadline())));

        // Match scholarships
        List<Scholarship> scholarships = scholarshipRepository.findAll();
        scholarships.stream()
                .filter(sc -> !sc.isArchived())
                .map(sc -> {
                    Set<String> itemTokens = tokenize(
                            sc.getTitle() + " " + nullStr(sc.getRegion()) + " " + nullStr(sc.getLevel())
                                    + " " + nullStr(sc.getFunder()) + " " + nullStr(sc.getDescription())
                                    + " " + nullStr(sc.getEligibility()));
                    int qOverlap = overlap(queryTokens, itemTokens);
                    int pOverlap = qOverlap > 0 ? Math.min(2, overlap(profileTokens, itemTokens)) : 0;
                    return new ScoredItem<>(sc, qOverlap * 3 + pOverlap);
                })
                .filter(s -> s.score > 0)
                .sorted(Comparator.comparingInt(ScoredItem<Scholarship>::score).reversed())
                .limit(3)
                .forEach(s -> citations.add(new CitationItem("SCHOLARSHIP", s.item.getId(),
                        s.item.getTitle(),
                        nullStr(s.item.getFunder()),
                        s.item.getDeadline())));

        while (citations.size() > 6) {
            citations.remove(citations.size() - 1);
        }

        String reply;
        if (citations.isEmpty()) {
            reply = "I couldn't find specific programs or scholarships matching your query in the current catalogue. "
                    + "Try keywords such as your field of interest (e.g. AI, ML, climate, public health), degree level, or region (e.g. UK, US, Europe).";
        } else {
            StringBuilder sb = new StringBuilder("Based on your query, here are some relevant options from the InsightNest catalogue:\n\n");
            citations.forEach(c -> sb.append("• ").append(c.title()).append(" (").append(c.type()).append(")\n"));
            sb.append("\nExplore each item for full details and application deadlines.");
            reply = sb.toString();
        }

        return new CounsellorResponse(reply, citations);
    }

    @Override
    public List<MatchmakerItem> matchProjects(User user) {
        StringBuilder profileBuilder = new StringBuilder();
        learnerProfileRepository.findByUser(user).ifPresent(p -> {
            profileBuilder.append(' ').append(nullStr(p.getEducationHistory()))
                    .append(' ').append(nullStr(p.getProjects()))
                    .append(' ').append(nullStr(p.getPublications()))
                    .append(' ').append(nullStr(p.getBio()))
                    .append(' ').append(nullStr(p.getHobbies()));
        });
        if (facultyProfileRepository != null) {
            facultyProfileRepository.findByUser(user).ifPresent(fp -> {
                profileBuilder.append(' ').append(nullStr(fp.getExpertise()))
                        .append(' ').append(nullStr(fp.getResearchInterests()))
                        .append(' ').append(nullStr(fp.getDepartment()))
                        .append(' ').append(nullStr(fp.getPublications()))
                        .append(' ').append(nullStr(fp.getBio()));
            });
        }
        if (profileService != null) {
            profileService.findUserProfile(user).ifPresent(up -> {
                profileBuilder.append(' ').append(nullStr(up.getDepartment()))
                        .append(' ').append(nullStr(up.getFunderFocusAreas()))
                        .append(' ').append(nullStr(up.getBio()));
            });
        }
        Set<String> profileTokens = tokenize(profileBuilder.toString());

        LocalDate today = LocalDate.now();
        List<ResearchProject> openProjects = researchProjectRepository.findAll().stream()
                .filter(p -> p.getStatus() == ResearchProjectStatus.OPEN)
                .filter(p -> p.getDeadline() == null || !p.getDeadline().isBefore(today))
                .toList();

        return openProjects.stream()
                .map(project -> {
                    Set<String> projectTokens = tokenize(
                            project.getTitle() + " " + nullStr(project.getDescription())
                                    + " " + nullStr(project.getTags()) + " " + nullStr(project.getRequiredSkills())
                                    + " " + nullStr(project.getField()));
                    int overlap = overlap(profileTokens, projectTokens);
                    int score = profileTokens.isEmpty() ? 50 : matchScore(overlap);
                    String rationale = overlap > 0
                            ? "Your profile shares " + overlap + " keyword(s) with this project's focus area."
                            : "Open research opportunity aligned with active lab recruitment.";
                    return new MatchmakerItem(ResearchProjectResponse.from(project), score, rationale);
                })
                .sorted(Comparator.comparingInt(MatchmakerItem::score).reversed()
                        .thenComparingLong(m -> m.project().id()))
                .toList();
    }

    @Override
    public LibrarianResponse librarian(LibrarianRequest request) {
        Set<String> tokens = tokenize(request.getQuestion());
        List<LibraryResource> resources = resourceRepository.findAll();

        record Scored(LibraryResource r, int score) {}
        List<Scored> ranked = resources.stream()
                .map(r -> new Scored(r, overlap(tokens,
                        tokenize(r.getTitle() + " " + nullStr(r.getDescription())
                                + " " + nullStr(r.getField()) + " " + nullStr(r.getAuthor())))))
                .filter(s -> s.score() > 0)
                .sorted(Comparator.comparingInt(Scored::score).reversed())
                .limit(5)
                .toList();

        if (ranked.isEmpty()) {
            return new LibrarianResponse(
                    "I couldn't find relevant resources in the archive for your question. "
                            + "Try broader terms or check the Library for all available materials.",
                    List.of());
        }

        StringBuilder answer = new StringBuilder("Here are the most relevant resources I found:\n\n");
        for (int i = 0; i < ranked.size(); i++) {
            Scored s = ranked.get(i);
            answer.append("[").append(i + 1).append("] **").append(s.r().getTitle()).append("**");
            if (s.r().getDescription() != null && !s.r().getDescription().isBlank()) {
                answer.append(": ").append(truncate(s.r().getDescription(), 110));
            }
            answer.append("\n");
        }

        List<LibrarianSourceItem> sources = ranked.stream()
                .map(s -> new LibrarianSourceItem(s.r().getId(), s.r().getTitle(),
                        s.r().getAuthor(), s.r().getYear(), s.score() / 10.0))
                .toList();

        return new LibrarianResponse(answer.toString(), sources);
    }

    @Override
    public DigestResponse digest(User user) {
        LocalDate today = LocalDate.now();
        int horizonDays = 14;
        if (profileService != null && user != null) {
            UserPreferencesDto prefs = profileService.getPreferences(user);
            horizonDays = prefs.sentinelHorizonDays();
        }
        LocalDate urgentCutoff = today.plusDays(horizonDays);
        LocalDate approachingCutoff = today.plusDays(90);

        List<DigestItem> urgent = new ArrayList<>();
        List<DigestItem> approaching = new ArrayList<>();
        List<DigestItem> webinarItems = new ArrayList<>();
        Set<Long> seenWebinarIds = new HashSet<>();

        // Saved items across PROGRAM, SCHOLARSHIP, RESEARCH_PROJECT, FUNDING_CAMPAIGN, VENUE, WEBINAR
        List<SavedItem> saved = savedItemRepository.findByUserOrderByCreatedAtDesc(user);
        for (SavedItem item : saved) {
            if (item.getItemType() == SavedItemType.PROGRAM) {
                programRepository.findById(item.getItemId()).ifPresent(p -> {
                    if (p.getApplicationDeadline() != null && !p.getApplicationDeadline().isBefore(today)) {
                        bucketDeadline(urgent, approaching, urgentCutoff, approachingCutoff,
                                new DigestItem("PROGRAM", p.getId(), p.getName(),
                                        p.getType() + (p.getUniversity() != null ? " · " + p.getUniversity().getName() : ""),
                                        p.getApplicationDeadline(), true));
                    }
                });
            } else if (item.getItemType() == SavedItemType.SCHOLARSHIP) {
                scholarshipRepository.findById(item.getItemId()).ifPresent(sc -> {
                    if (sc.getDeadline() != null && !sc.getDeadline().isBefore(today)) {
                        bucketDeadline(urgent, approaching, urgentCutoff, approachingCutoff,
                                new DigestItem("SCHOLARSHIP", sc.getId(), sc.getTitle(),
                                        nullStr(sc.getFunder()), sc.getDeadline(), true));
                    }
                });
            } else if (item.getItemType() == SavedItemType.RESEARCH_PROJECT) {
                researchProjectRepository.findById(item.getItemId()).ifPresent(rp -> {
                    if (rp.getDeadline() != null && !rp.getDeadline().isBefore(today)) {
                        bucketDeadline(urgent, approaching, urgentCutoff, approachingCutoff,
                                new DigestItem("RESEARCH_PROJECT", rp.getId(), rp.getTitle(),
                                        nullStr(rp.getLab()) + (rp.getInstitution() != null ? " · " + rp.getInstitution() : ""),
                                        rp.getDeadline(), true));
                    }
                });
            } else if (item.getItemType() == SavedItemType.FUNDING_CAMPAIGN && fundingCampaignRepository != null) {
                fundingCampaignRepository.findById(item.getItemId()).ifPresent(c -> {
                    if (c.getDeadline() != null && !c.getDeadline().isBefore(today)) {
                        bucketDeadline(urgent, approaching, urgentCutoff, approachingCutoff,
                                new DigestItem("FUNDING_CAMPAIGN", c.getId(), c.getTitle(),
                                        nullStr(c.getInstitution()), c.getDeadline(), true));
                    }
                });
            } else if (item.getItemType() == SavedItemType.VENUE && academicVenueRepository != null) {
                academicVenueRepository.findById(item.getItemId()).ifPresent(v -> {
                    if (v.getNextDeadline() != null && !v.getNextDeadline().isBefore(today)) {
                        bucketDeadline(urgent, approaching, urgentCutoff, approachingCutoff,
                                new DigestItem("VENUE", v.getId(), v.getName(),
                                        nullStr(v.getShortName()) + (v.getQuartileOrTier() != null ? " · " + v.getQuartileOrTier() : ""),
                                        v.getNextDeadline(), true));
                    }
                });
            } else if (item.getItemType() == SavedItemType.WEBINAR && webinarRepository != null) {
                webinarRepository.findById(item.getItemId()).ifPresent(w -> {
                    if (w.getScheduledAt() != null && w.getScheduledAt().isAfter(LocalDateTime.now())
                            && seenWebinarIds.add(w.getId())) {
                        webinarItems.add(new DigestItem("WEBINAR", w.getId(), w.getTitle(),
                                w.getHost() != null ? w.getHost().getFullName() : "",
                                w.getScheduledAt().toLocalDate(), true));
                    }
                });
            }
        }

        // Manuscript submission plans (upcoming journal/conference deadlines)
        List<SubmissionPlan> plans = submissionPlanRepository.findByUserOrderByTargetDeadlineAscCreatedAtDesc(user);
        for (SubmissionPlan plan : plans) {
            if (plan.getStatus() != SubmissionPlanStatus.SUBMITTED
                    && plan.getStatus() != SubmissionPlanStatus.ACCEPTED
                    && plan.getTargetDeadline() != null
                    && !plan.getTargetDeadline().isBefore(today)) {
                bucketDeadline(urgent, approaching, urgentCutoff, approachingCutoff,
                        new DigestItem(
                                "SUBMISSION_PLAN",
                                plan.getId(),
                                plan.getManuscriptTitle(),
                                plan.getVenueName() + (plan.getVenueType() != null ? " · " + plan.getVenueType() : ""),
                                plan.getTargetDeadline(),
                                true));
            }
        }

        // Webinar registrations
        List<WebinarRegistration> registrations = webinarRegistrationRepository.findByUser(user);
        for (WebinarRegistration reg : registrations) {
            if (reg.getStatus() == WebinarRegistrationStatus.REGISTERED) {
                Webinar w = reg.getWebinar();
                if (w.getScheduledAt() != null && w.getScheduledAt().isAfter(LocalDateTime.now())
                        && seenWebinarIds.add(w.getId())) {
                    LocalDate wDate = w.getScheduledAt().toLocalDate();
                    webinarItems.add(new DigestItem("WEBINAR", w.getId(), w.getTitle(),
                            w.getHost() != null ? w.getHost().getFullName() : "", wDate, true));
                }
            }
        }

        // Add catalogue suggestions (tracked = false) with upcoming deadlines if no tracked urgent items exist
        if (urgent.isEmpty()) {
            LocalDate fallbackWindow = today.plusDays(Math.max(horizonDays, 30));
            programRepository.findAll().stream()
                    .filter(p -> !p.isArchived() && p.getApplicationDeadline() != null
                            && !p.getApplicationDeadline().isBefore(today)
                            && !p.getApplicationDeadline().isAfter(fallbackWindow))
                    .sorted(Comparator.comparing(Program::getApplicationDeadline))
                    .limit(3)
                    .forEach(p -> urgent.add(new DigestItem("PROGRAM", p.getId(), p.getName(),
                            p.getType(), p.getApplicationDeadline(), false)));

            scholarshipRepository.findAll().stream()
                    .filter(sc -> !sc.isArchived() && sc.getDeadline() != null
                            && !sc.getDeadline().isBefore(today)
                            && !sc.getDeadline().isAfter(fallbackWindow))
                    .sorted(Comparator.comparing(Scholarship::getDeadline))
                    .limit(3)
                    .forEach(sc -> urgent.add(new DigestItem("SCHOLARSHIP", sc.getId(), sc.getTitle(),
                            nullStr(sc.getFunder()), sc.getDeadline(), false)));
        }

        Comparator<DigestItem> chronological = Comparator
                .comparing(DigestItem::deadline, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(DigestItem::title, String.CASE_INSENSITIVE_ORDER);
        urgent.sort(chronological);
        approaching.sort(chronological);
        webinarItems.sort(chronological);

        return new DigestResponse(Instant.now(), urgent, approaching, webinarItems);
    }

    private void bucketDeadline(
            List<DigestItem> urgent,
            List<DigestItem> approaching,
            LocalDate urgentCutoff,
            LocalDate approachingCutoff,
            DigestItem item
    ) {
        if (item.deadline() == null) return;
        if (!item.deadline().isAfter(urgentCutoff)) {
            urgent.add(item);
        } else if (!item.deadline().isAfter(approachingCutoff)) {
            approaching.add(item);
        }
    }

    private Set<String> loadCurrentUserTokens() {
        if (userService == null) {
            return Set.of();
        }
        Optional<User> current = userService.findCurrentUser();
        if (current.isEmpty()) {
            return Set.of();
        }
        User u = current.get();
        StringBuilder sb = new StringBuilder();
        learnerProfileRepository.findByUser(u).ifPresent(lp -> {
            sb.append(' ').append(nullStr(lp.getEducationHistory()))
                    .append(' ').append(nullStr(lp.getProjects()))
                    .append(' ').append(nullStr(lp.getHobbies()))
                    .append(' ').append(nullStr(lp.getBio()));
        });
        if (profileService != null) {
            profileService.findUserProfile(u).ifPresent((UserProfile up) -> {
                sb.append(' ').append(nullStr(up.getDepartment()))
                        .append(' ').append(nullStr(up.getBio()));
            });
        }
        return tokenize(sb.toString());
    }

    // -- helpers --

    static Set<String> tokenize(String text) {
        if (text == null || text.isBlank()) return Set.of();
        return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))
                .filter(t -> t.length() > 2 || PRESERVED_TWO_CHAR_TOKENS.contains(t))
                .collect(Collectors.toSet());
    }

    private static int overlap(Set<String> a, Set<String> b) {
        Set<String> intersection = new HashSet<>(a);
        intersection.retainAll(b);
        return intersection.size();
    }

    private static String nullStr(String s) {
        return s == null ? "" : s;
    }

    private static String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private static int matchScore(int overlap) {
        return (int) Math.round(30 + 69 * (1 - Math.exp(-overlap / 4.0)));
    }

    private record ScoredItem<T>(T item, int score) {}
}

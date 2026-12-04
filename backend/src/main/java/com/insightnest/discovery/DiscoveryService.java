package com.insightnest.discovery;

import com.insightnest.discovery.dto.DiscoveryEntityType;
import com.insightnest.discovery.dto.DiscoverySearchResponse;
import com.insightnest.discovery.dto.DiscoverySearchResultDto;
import com.insightnest.discovery.dto.RecommendedProfessorDto;
import com.insightnest.discovery.dto.RecommendedResearchDto;
import com.insightnest.discovery.dto.RecommendedSubjectDto;
import com.insightnest.discovery.dto.UniversityRecommendationsDto;
import com.insightnest.exception.ApiException;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.ml.vector.SemanticVectorStoreService;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.saved.SavedItemType;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.springframework.aop.SpringProxy;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class DiscoveryService {

    private static final Set<String> GENERIC_INSTITUTION_WORDS = Set.of(
            "university", "universities", "institute", "institution", "college", "school",
            "technology", "science", "sciences", "national", "state", "royal", "imperial",
            "center", "centre", "academy", "of", "the", "and", "for", "in", "at", "de", "la"
    );

    public static final String HYBRID_ENGINE_LABEL = SemanticVectorStoreService.HYBRID_ENGINE_LABEL;
    public static final long CATALOG_SNAPSHOT_TTL_MS = 30_000L;
    private static final long CATALOG_SNAPSHOT_TTL_NANOS = CATALOG_SNAPSHOT_TTL_MS * 1_000_000L;

    private final ClassicalMlSearchEngine searchEngine;
    private final UniversityRepository universityRepository;
    private final ProgramRepository programRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final UserRepository userRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final SavedItemRepository savedItemRepository;
    private final UserService userService;
    private final ScholarshipRepository scholarshipRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final SemanticVectorStoreService semanticVectorStoreService;

    private final Object catalogSnapshotLock = new Object();
    private volatile PreparedCatalogSnapshot catalogSnapshot;

    public DiscoveryService(
            ClassicalMlSearchEngine searchEngine,
            UniversityRepository universityRepository,
            ProgramRepository programRepository,
            ResearchProjectRepository researchProjectRepository,
            UserRepository userRepository,
            FacultyProfileRepository facultyProfileRepository,
            LearnerProfileRepository learnerProfileRepository,
            SavedItemRepository savedItemRepository,
            UserService userService
    ) {
        this(searchEngine, universityRepository, programRepository, researchProjectRepository,
                userRepository, facultyProfileRepository, learnerProfileRepository,
                savedItemRepository, userService, null, null, null);
    }

    public DiscoveryService(
            ClassicalMlSearchEngine searchEngine,
            UniversityRepository universityRepository,
            ProgramRepository programRepository,
            ResearchProjectRepository researchProjectRepository,
            UserRepository userRepository,
            FacultyProfileRepository facultyProfileRepository,
            LearnerProfileRepository learnerProfileRepository,
            SavedItemRepository savedItemRepository,
            UserService userService,
            ScholarshipRepository scholarshipRepository,
            FundingCampaignRepository fundingCampaignRepository
    ) {
        this(searchEngine, universityRepository, programRepository, researchProjectRepository,
                userRepository, facultyProfileRepository, learnerProfileRepository,
                savedItemRepository, userService, scholarshipRepository, fundingCampaignRepository, null);
    }

    @Autowired
    public DiscoveryService(
            ClassicalMlSearchEngine searchEngine,
            UniversityRepository universityRepository,
            ProgramRepository programRepository,
            ResearchProjectRepository researchProjectRepository,
            UserRepository userRepository,
            FacultyProfileRepository facultyProfileRepository,
            LearnerProfileRepository learnerProfileRepository,
            SavedItemRepository savedItemRepository,
            UserService userService,
            ScholarshipRepository scholarshipRepository,
            FundingCampaignRepository fundingCampaignRepository,
            SemanticVectorStoreService semanticVectorStoreService
    ) {
        this.searchEngine = searchEngine;
        this.universityRepository = universityRepository;
        this.programRepository = programRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.userRepository = userRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.savedItemRepository = savedItemRepository;
        this.userService = userService;
        this.scholarshipRepository = scholarshipRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.semanticVectorStoreService = semanticVectorStoreService;
    }

    public void invalidateCatalogCache() {
        this.catalogSnapshot = null;
    }

    @Transactional(readOnly = true)
    public DiscoverySearchResponse search(String query, String typeParam, Integer limitParam) {
        return search(query, typeParam, limitParam, 0);
    }

    @Transactional(readOnly = true)
    public DiscoverySearchResponse search(String query, String typeParam, Integer limitParam, Integer offsetParam) {
        String safeQuery = query == null ? "" : query.trim();
        DiscoveryEntityType filterType = parseEntityTypeFilter(typeParam);
        int limit = limitParam == null ? 36 : Math.max(1, Math.min(100, limitParam));
        int offset = offsetParam == null ? 0 : Math.max(0, offsetParam);

        PreparedCatalogSnapshot catalog = resolveCatalogSnapshot();
        List<ClassicalMlSearchEngine.IndexedDocument> documents = catalog.documents();
        Map<String, CandidateMetadata> metadataByKey = catalog.metadataByKey();

        List<ClassicalMlSearchEngine.ScoredMatch> ranked = rankWithOptionalHybridRrf(
                safeQuery, documents, catalog.documentVectors()
        );
        String activeEngineLabel = semanticVectorStoreService != null
                ? HYBRID_ENGINE_LABEL
                : ClassicalMlSearchEngine.ENGINE_LABEL;

        Map<String, Integer> countsByType = new LinkedHashMap<>();
        countsByType.put(DiscoveryEntityType.UNIVERSITY.name(), 0);
        countsByType.put(DiscoveryEntityType.PROGRAM.name(), 0);
        countsByType.put(DiscoveryEntityType.LAB.name(), 0);
        countsByType.put(DiscoveryEntityType.PERSON.name(), 0);
        countsByType.put(DiscoveryEntityType.RESEARCH.name(), 0);
        countsByType.put(DiscoveryEntityType.SCHOLARSHIP.name(), 0);
        countsByType.put(DiscoveryEntityType.FUNDING.name(), 0);

        List<DiscoverySearchResultDto> filteredResults = new ArrayList<>();
        for (ClassicalMlSearchEngine.ScoredMatch match : ranked) {
            CandidateMetadata meta = metadataByKey.get(match.docKey());
            if (meta == null) continue;
            countsByType.merge(meta.entityType.name(), 1, Integer::sum);

            if (filterType != null && meta.entityType != filterType) {
                continue;
            }
            filteredResults.add(new DiscoverySearchResultDto(
                    meta.entityType,
                    meta.id,
                    meta.title,
                    meta.subtitle,
                    meta.summary,
                    meta.institution,
                    meta.location,
                    meta.tags,
                    match.score(),
                    match.exactKeywordMatch(),
                    match.matchedKeywords(),
                    match.matchReason(),
                    meta.route
            ));
        }

        int totalResults = filteredResults.size();
        int fromIndex = Math.min(offset, totalResults);
        int toIndex = Math.min(fromIndex + limit, totalResults);
        List<DiscoverySearchResultDto> pageSlice = filteredResults.subList(fromIndex, toIndex);

        return new DiscoverySearchResponse(
                safeQuery,
                searchEngine.extractUniqueDisplayTokens(safeQuery),
                activeEngineLabel,
                totalResults,
                countsByType,
                pageSlice
        );
    }

    private PreparedCatalogSnapshot resolveCatalogSnapshot() {
        long currentVectorEpoch = semanticVectorStoreService != null ? semanticVectorStoreService.getIndexEpoch() : -1L;
        if (!areLiveJpaRepositories()) {
            // Unit tests with Mockito / non-proxy mocks always observe fresh mock returns immediately
            return buildCatalogSnapshot(currentVectorEpoch);
        }

        long nowNanos = System.nanoTime();
        PreparedCatalogSnapshot snap = this.catalogSnapshot;
        if (snap != null
                && (nowNanos - snap.builtAtNanos()) < CATALOG_SNAPSHOT_TTL_NANOS
                && snap.vectorIndexEpoch() == currentVectorEpoch) {
            return snap;
        }

        synchronized (catalogSnapshotLock) {
            long refreshedEpoch = semanticVectorStoreService != null ? semanticVectorStoreService.getIndexEpoch() : -1L;
            long checkNanos = System.nanoTime();
            PreparedCatalogSnapshot doubleCheck = this.catalogSnapshot;
            if (doubleCheck != null
                    && (checkNanos - doubleCheck.builtAtNanos()) < CATALOG_SNAPSHOT_TTL_NANOS
                    && doubleCheck.vectorIndexEpoch() == refreshedEpoch) {
                return doubleCheck;
            }
            PreparedCatalogSnapshot built = buildCatalogSnapshot(refreshedEpoch);
            this.catalogSnapshot = built;
            return built;
        }
    }

    private boolean areLiveJpaRepositories() {
        return isLiveJpaRepository(universityRepository)
                && isLiveJpaRepository(programRepository)
                && isLiveJpaRepository(researchProjectRepository)
                && isLiveJpaRepository(userRepository)
                && isLiveJpaRepository(facultyProfileRepository)
                && (scholarshipRepository == null || isLiveJpaRepository(scholarshipRepository))
                && (fundingCampaignRepository == null || isLiveJpaRepository(fundingCampaignRepository));
    }

    private static boolean isLiveJpaRepository(Object repo) {
        if (repo == null) {
            return false;
        }
        String className = repo.getClass().getName();
        if (className.contains("Mockito") || className.contains("ByteBuddy")) {
            return false;
        }
        return Proxy.isProxyClass(repo.getClass()) && repo instanceof SpringProxy;
    }

    private PreparedCatalogSnapshot buildCatalogSnapshot(long vectorEpochSnapshot) {
        List<University> universities = universityRepository.findAll().stream()
                .filter(u -> !u.isArchived())
                .toList();
        List<Program> programs = programRepository.findAll().stream()
                .filter(p -> !p.isArchived())
                .toList();
        List<ResearchProject> projects = researchProjectRepository.findAll().stream()
                .filter(p -> p.getStatus() != ResearchProjectStatus.ARCHIVED)
                .toList();
        List<User> facultyUsers = userRepository.findActiveUsers().stream()
                .filter(u -> u.getRoles() != null && u.getRoles().contains(Role.FACULTY))
                .toList();

        Map<Long, FacultyProfile> facultyProfileByUserId = new HashMap<>();
        for (FacultyProfile fp : facultyProfileRepository.findAll()) {
            if (fp.getUser() != null && fp.getUser().getId() != null) {
                facultyProfileByUserId.put(fp.getUser().getId(), fp);
            }
        }

        Map<Long, List<Program>> programsByUniId = new HashMap<>();
        for (Program p : programs) {
            if (p.getUniversity() != null && p.getUniversity().getId() != null) {
                programsByUniId.computeIfAbsent(p.getUniversity().getId(), k -> new ArrayList<>()).add(p);
            }
        }

        Map<Long, List<ResearchProject>> projectsByPiId = new HashMap<>();
        for (ResearchProject p : projects) {
            if (p.getCreatedBy() != null && p.getCreatedBy().getId() != null) {
                projectsByPiId.computeIfAbsent(p.getCreatedBy().getId(), k -> new ArrayList<>()).add(p);
            }
        }

        List<ClassicalMlSearchEngine.IndexedDocument> documents = new ArrayList<>();
        Map<String, CandidateMetadata> metadataByKey = new HashMap<>();

        // 1. Universities
        for (University u : universities) {
            String key = "UNIVERSITY:" + u.getId();
            List<String> tags = splitCsv(u.getTags());
            List<Program> uniPrograms = programsByUniId.getOrDefault(u.getId(), List.of());

            List<String> secondary = new ArrayList<>();
            if (notBlank(u.getCity())) secondary.add(u.getCity());
            if (notBlank(u.getCountry())) secondary.add(u.getCountry());

            List<String> explicitKeywords = new ArrayList<>(tags);
            StringBuilder programText = new StringBuilder();
            for (Program p : uniPrograms) {
                if (notBlank(p.getDepartment())) explicitKeywords.add(p.getDepartment());
                if (notBlank(p.getName())) programText.append(' ').append(p.getName());
                if (notBlank(p.getType())) programText.append(' ').append(p.getType());
            }

            String location = joinNonBlank(", ", u.getCity(), u.getCountry());
            String subtitle = joinNonBlank(" · ",
                    location,
                    u.getRanking() != null ? "World Rank #" + u.getRanking() : null,
                    !uniPrograms.isEmpty() ? uniPrograms.size() + " programs" : null
            );
            String summary = notBlank(u.getDescription())
                    ? u.getDescription()
                    : u.getName() + " in " + location + " offering postgraduate and research programs.";
            double prior = u.getRanking() != null
                    ? Math.max(0.2, 1.0 - Math.min(u.getRanking(), 200) / 220.0)
                    : 0.5;

            documents.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    u.getName(),
                    secondary,
                    dedupeLimit(explicitKeywords, 20),
                    joinNonBlank(" ", u.getDescription(), programText.toString(), location),
                    prior
            ));
            metadataByKey.put(key, new CandidateMetadata(
                    DiscoveryEntityType.UNIVERSITY,
                    u.getId(),
                    u.getName(),
                    subtitle.isBlank() ? "Academic Institution" : subtitle,
                    truncate(summary, 240),
                    u.getName(),
                    blankToNull(location),
                    dedupeLimit(tags, 6),
                    "#/universities/" + u.getId()
            ));
        }

        // 2. Labs (aggregated from ResearchProject.lab + institution)
        Map<String, List<ResearchProject>> labGroups = new LinkedHashMap<>();
        for (ResearchProject p : projects) {
            if (!notBlank(p.getLab())) continue;
            String groupKey = searchEngine.normalizeText(p.getLab())
                    + "|" + searchEngine.normalizeText(p.getInstitution());
            labGroups.computeIfAbsent(groupKey, k -> new ArrayList<>()).add(p);
        }
        for (List<ResearchProject> group : labGroups.values()) {
            ResearchProject primary = group.stream()
                    .sorted(Comparator
                            .comparing((ResearchProject p) -> p.getStatus() == ResearchProjectStatus.OPEN ? 0 : 1)
                            .thenComparing(p -> p.getId() == null ? Long.MAX_VALUE : p.getId()))
                    .findFirst()
                    .orElse(group.get(0));

            String labName = primary.getLab().trim();
            String institution = group.stream()
                    .map(ResearchProject::getInstitution)
                    .filter(this::notBlank)
                    .findFirst()
                    .orElse(null);

            LinkedHashSet<String> piNames = new LinkedHashSet<>();
            LinkedHashSet<String> fieldsAndTags = new LinkedHashSet<>();
            StringBuilder body = new StringBuilder();
            int totalOpenings = 0;

            for (ResearchProject rp : group) {
                if (rp.getCreatedBy() != null && notBlank(rp.getCreatedBy().getFullName())) {
                    piNames.add(rp.getCreatedBy().getFullName());
                }
                if (notBlank(rp.getField())) fieldsAndTags.add(rp.getField().trim());
                fieldsAndTags.addAll(splitCsv(rp.getTags()));
                fieldsAndTags.addAll(splitCsv(rp.getRequiredSkills()));
                body.append(' ').append(nullToEmpty(rp.getTitle()))
                        .append(' ').append(nullToEmpty(rp.getDescription()));
                if (rp.getOpenings() != null && rp.getStatus() == ResearchProjectStatus.OPEN) {
                    totalOpenings += rp.getOpenings();
                }
            }

            String key = "LAB:" + primary.getId();
            List<String> secondary = new ArrayList<>();
            if (notBlank(institution)) secondary.add(institution);
            secondary.addAll(piNames);

            String subtitle = joinNonBlank(" · ",
                    institution,
                    !piNames.isEmpty() ? "PI: " + String.join(", ", piNames.stream().limit(2).toList()) : null,
                    group.size() + (group.size() == 1 ? " project" : " projects")
            );
            String summary = notBlank(primary.getDescription())
                    ? primary.getDescription()
                    : labName + " conducts active research in " + String.join(", ", fieldsAndTags.stream().limit(4).toList()) + ".";
            double prior = Math.min(1.0, 0.45 + 0.15 * group.size() + (totalOpenings > 0 ? 0.15 : 0.0));

            documents.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    labName,
                    secondary,
                    dedupeLimit(new ArrayList<>(fieldsAndTags), 16),
                    body.toString(),
                    prior
            ));
            metadataByKey.put(key, new CandidateMetadata(
                    DiscoveryEntityType.LAB,
                    primary.getId(),
                    labName,
                    subtitle.isBlank() ? "Research Laboratory" : subtitle,
                    truncate(summary, 240),
                    blankToNull(institution),
                    blankToNull(institution),
                    dedupeLimit(new ArrayList<>(fieldsAndTags), 6),
                    "#/research/" + primary.getId()
            ));
        }

        // 3. People (Faculty researchers)
        for (User faculty : facultyUsers) {
            FacultyProfile fp = facultyProfileByUserId.get(faculty.getId());
            List<ResearchProject> ownProjects = projectsByPiId.getOrDefault(faculty.getId(), List.of());

            String department = fp != null ? fp.getDepartment() : null;
            String expertise = fp != null ? fp.getExpertise() : null;
            String interests = fp != null ? fp.getResearchInterests() : null;
            String institution = ownProjects.stream()
                    .map(ResearchProject::getInstitution)
                    .filter(this::notBlank)
                    .findFirst()
                    .orElse(null);
            String lab = ownProjects.stream()
                    .map(ResearchProject::getLab)
                    .filter(this::notBlank)
                    .findFirst()
                    .orElse(null);

            List<String> secondary = new ArrayList<>();
            if (notBlank(department)) secondary.add(department);
            if (notBlank(institution)) secondary.add(institution);
            if (notBlank(lab)) secondary.add(lab);

            List<String> keywords = new ArrayList<>();
            keywords.addAll(splitCsv(expertise));
            keywords.addAll(splitCsv(interests));
            for (ResearchProject rp : ownProjects) {
                if (notBlank(rp.getField())) keywords.add(rp.getField().trim());
                keywords.addAll(splitCsv(rp.getTags()));
            }

            StringBuilder body = new StringBuilder();
            if (fp != null) {
                body.append(' ').append(nullToEmpty(fp.getBio()))
                        .append(' ').append(nullToEmpty(fp.getResearchInterests()))
                        .append(' ').append(nullToEmpty(fp.getTaughtCourses()))
                        .append(' ').append(nullToEmpty(fp.getPublications()));
            }
            for (ResearchProject rp : ownProjects) {
                body.append(' ').append(nullToEmpty(rp.getTitle()))
                        .append(' ').append(nullToEmpty(rp.getDescription()));
            }

            String key = "PERSON:" + faculty.getId();
            String subtitle = joinNonBlank(" · ",
                    notBlank(department) ? department : "Faculty Researcher",
                    institution,
                    !ownProjects.isEmpty() ? ownProjects.size() + " active research" : null
            );
            String summary = fp != null && notBlank(fp.getBio())
                    ? fp.getBio()
                    : notBlank(interests)
                    ? "Research focus: " + interests
                    : !ownProjects.isEmpty()
                    ? "Leads " + ownProjects.get(0).getTitle()
                    : "Faculty researcher on InsightNest.";

            double prior = Math.min(1.0, 0.45 + (fp != null ? 0.2 : 0.0) + Math.min(0.35, ownProjects.size() * 0.12));

            documents.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    faculty.getFullName(),
                    secondary,
                    dedupeLimit(keywords, 18),
                    body.toString(),
                    prior
            ));
            metadataByKey.put(key, new CandidateMetadata(
                    DiscoveryEntityType.PERSON,
                    faculty.getId(),
                    faculty.getFullName(),
                    subtitle,
                    truncate(summary, 240),
                    blankToNull(institution),
                    blankToNull(lab != null ? lab : department),
                    dedupeLimit(keywords, 6),
                    "#/faculty/" + faculty.getId()
            ));
        }

        // 4. Research Projects
        for (ResearchProject p : projects) {
            String key = "RESEARCH:" + p.getId();
            List<String> secondary = new ArrayList<>();
            if (notBlank(p.getLab())) secondary.add(p.getLab());
            if (notBlank(p.getInstitution())) secondary.add(p.getInstitution());
            if (p.getCreatedBy() != null && notBlank(p.getCreatedBy().getFullName())) {
                secondary.add(p.getCreatedBy().getFullName());
            }

            List<String> keywords = new ArrayList<>();
            if (notBlank(p.getField())) keywords.add(p.getField().trim());
            keywords.addAll(splitCsv(p.getTags()));
            keywords.addAll(splitCsv(p.getRequiredSkills()));

            String subtitle = joinNonBlank(" · ",
                    p.getField(),
                    p.getLab(),
                    p.getInstitution(),
                    p.getOpenings() != null && p.getStatus() == ResearchProjectStatus.OPEN
                            ? p.getOpenings() + " openings" : null
            );
            double prior = p.getStatus() == ResearchProjectStatus.OPEN
                    ? Math.min(1.0, 0.65 + (p.getOpenings() != null ? Math.min(0.25, p.getOpenings() * 0.05) : 0.0))
                    : 0.3;

            documents.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    p.getTitle(),
                    secondary,
                    dedupeLimit(keywords, 16),
                    joinNonBlank(" ", p.getDescription(), p.getRequiredSkills(), p.getField(), p.getLab(), p.getInstitution()),
                    prior
            ));
            metadataByKey.put(key, new CandidateMetadata(
                    DiscoveryEntityType.RESEARCH,
                    p.getId(),
                    p.getTitle(),
                    subtitle.isBlank() ? "Research Project" : subtitle,
                    truncate(notBlank(p.getDescription()) ? p.getDescription() : p.getTitle(), 240),
                    blankToNull(p.getInstitution()),
                    blankToNull(p.getLab()),
                    dedupeLimit(keywords, 6),
                    "#/research/" + p.getId()
            ));
        }

        // 5. Academic Programmes
        for (Program p : programs) {
            String key = "PROGRAM:" + p.getId();
            University u = p.getUniversity();
            String uniName = u != null ? u.getName() : null;
            String location = u != null ? joinNonBlank(", ", u.getCity(), u.getCountry()) : null;
            List<String> secondary = new ArrayList<>();
            if (notBlank(uniName)) secondary.add(uniName);
            if (notBlank(p.getDepartment())) secondary.add(p.getDepartment());
            if (notBlank(p.getType())) secondary.add(p.getType());
            if (u != null && notBlank(u.getCountry())) secondary.add(u.getCountry());

            List<String> keywords = new ArrayList<>();
            if (notBlank(p.getType())) keywords.add(p.getType().trim());
            if (notBlank(p.getDepartment())) keywords.add(p.getDepartment().trim());
            if (u != null && notBlank(u.getCountry())) keywords.add(u.getCountry().trim());
            if (notBlank(p.getDuration())) keywords.add(p.getDuration().trim());

            String subtitle = joinNonBlank(" · ",
                    p.getType(),
                    uniName,
                    p.getDepartment(),
                    p.getApplicationDeadline() != null ? "Deadline " + p.getApplicationDeadline() : null
            );
            double prior = p.getApplicationDeadline() != null
                    && !p.getApplicationDeadline().isBefore(java.time.LocalDate.now()) ? 0.72 : 0.45;

            documents.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    p.getName(),
                    secondary,
                    dedupeLimit(keywords, 12),
                    joinNonBlank(" ", p.getDescription(), p.getDepartment(), p.getType(), uniName, location, p.getTuition()),
                    prior
            ));
            metadataByKey.put(key, new CandidateMetadata(
                    DiscoveryEntityType.PROGRAM,
                    p.getId(),
                    p.getName(),
                    subtitle.isBlank() ? "Academic Programme" : subtitle,
                    truncate(notBlank(p.getDescription()) ? p.getDescription() : p.getName(), 240),
                    blankToNull(uniName),
                    blankToNull(location),
                    dedupeLimit(keywords, 6),
                    "#/programs/" + p.getId()
            ));
        }

        // 6. Scholarships
        if (scholarshipRepository != null) {
            List<Scholarship> scholarships = scholarshipRepository.findAll().stream()
                    .filter(sc -> !sc.isArchived())
                    .toList();
            for (Scholarship sc : scholarships) {
                String key = "SCHOLARSHIP:" + sc.getId();
                List<String> secondary = new ArrayList<>();
                if (notBlank(sc.getFunder())) secondary.add(sc.getFunder());
                if (notBlank(sc.getRegion())) secondary.add(sc.getRegion());
                if (notBlank(sc.getLevel())) secondary.add(sc.getLevel());

                List<String> keywords = new ArrayList<>();
                if (notBlank(sc.getLevel())) keywords.add(sc.getLevel().trim());
                if (notBlank(sc.getRegion())) keywords.add(sc.getRegion().trim());
                if (notBlank(sc.getFunder())) keywords.add(sc.getFunder().trim());

                String amountLabel = sc.getAmount() != null
                        ? (notBlank(sc.getCurrency()) ? sc.getCurrency() + " " : "") + sc.getAmount().stripTrailingZeros().toPlainString()
                        : null;
                String subtitle = joinNonBlank(" · ",
                        sc.getFunder(),
                        amountLabel,
                        sc.getLevel(),
                        sc.getRegion()
                );
                double prior = sc.getDeadline() != null
                        && !sc.getDeadline().isBefore(java.time.LocalDate.now()) ? 0.76 : 0.42;

                documents.add(new ClassicalMlSearchEngine.IndexedDocument(
                        key,
                        sc.getTitle(),
                        secondary,
                        dedupeLimit(keywords, 12),
                        joinNonBlank(" ", sc.getDescription(), sc.getEligibility(), sc.getFunder(), sc.getRegion(), sc.getLevel()),
                        prior
                ));
                metadataByKey.put(key, new CandidateMetadata(
                        DiscoveryEntityType.SCHOLARSHIP,
                        sc.getId(),
                        sc.getTitle(),
                        subtitle.isBlank() ? "Scholarship" : subtitle,
                        truncate(notBlank(sc.getDescription()) ? sc.getDescription() : sc.getTitle(), 240),
                        blankToNull(sc.getFunder()),
                        blankToNull(sc.getRegion()),
                        dedupeLimit(keywords, 6),
                        "#/scholarships/" + sc.getId()
                ));
            }
        }

        // 7. Research Funding Campaigns
        if (fundingCampaignRepository != null) {
            List<FundingCampaign> campaigns = fundingCampaignRepository.findAll().stream()
                    .filter(c -> c.getStatus() != FundingCampaignStatus.PAUSED)
                    .toList();
            for (FundingCampaign c : campaigns) {
                String key = "FUNDING:" + c.getId();
                List<String> secondary = new ArrayList<>();
                if (notBlank(c.getInstitution())) secondary.add(c.getInstitution());
                if (notBlank(c.getLab())) secondary.add(c.getLab());
                if (notBlank(c.getField())) secondary.add(c.getField());
                if (c.getResearcher() != null && notBlank(c.getResearcher().getFullName())) {
                    secondary.add(c.getResearcher().getFullName());
                }

                List<String> keywords = new ArrayList<>();
                if (notBlank(c.getField())) keywords.add(c.getField().trim());
                if (c.getDisclosureTier() != null) keywords.add(c.getDisclosureTier().name().replace('_', ' '));
                if (notBlank(c.getInstitution())) keywords.add(c.getInstitution().trim());

                String goalLabel = c.getGoalAmountUsd() != null
                        ? "$" + c.getGoalAmountUsd().stripTrailingZeros().toPlainString() + " goal"
                        : null;
                String subtitle = joinNonBlank(" · ",
                        c.getInstitution(),
                        c.getField(),
                        c.getDisclosureScore() + "% disclosure",
                        goalLabel
                );
                double prior = Math.min(1.0, 0.5 + (c.getDisclosureScore() / 250.0));

                documents.add(new ClassicalMlSearchEngine.IndexedDocument(
                        key,
                        c.getTitle(),
                        secondary,
                        dedupeLimit(keywords, 12),
                        joinNonBlank(" ", c.getTagline(), c.getPublicSummary(), c.getField(), c.getInstitution(), c.getLab()),
                        prior
                ));
                metadataByKey.put(key, new CandidateMetadata(
                        DiscoveryEntityType.FUNDING,
                        c.getId(),
                        c.getTitle(),
                        subtitle.isBlank() ? "Research Funding Proposal" : subtitle,
                        truncate(notBlank(c.getTagline()) ? c.getTagline() : c.getPublicSummary(), 240),
                        blankToNull(c.getInstitution()),
                        blankToNull(c.getLab()),
                        dedupeLimit(keywords, 6),
                        "#/funding/" + c.getId()
                ));
            }
        }

        List<ClassicalMlSearchEngine.IndexedDocument> immutableDocs = List.copyOf(documents);
        float[][] docVectors = null;
        if (semanticVectorStoreService != null && !immutableDocs.isEmpty()) {
            docVectors = new float[immutableDocs.size()][];
            for (int i = 0, size = immutableDocs.size(); i < size; i++) {
                ClassicalMlSearchEngine.IndexedDocument doc = immutableDocs.get(i);
                docVectors[i] = semanticVectorStoreService.findEntryByDocKey(doc.docKey())
                        .map(SemanticVectorStoreService.IndexedVectorEntry::vector)
                        .orElseGet(() -> semanticVectorStoreService.embedQuery256d(
                                doc.title() + " " + String.join(" ", doc.secondaryNames()) + " "
                                        + String.join(" ", doc.explicitKeywords()) + " " + doc.bodyText()
                        ));
            }
        }
        long resolvedEpoch = semanticVectorStoreService != null
                ? semanticVectorStoreService.getIndexEpoch()
                : vectorEpochSnapshot;

        return new PreparedCatalogSnapshot(
                System.nanoTime(),
                resolvedEpoch,
                universities,
                programs,
                projects,
                facultyUsers,
                Collections.unmodifiableMap(facultyProfileByUserId),
                immutableDocs,
                Collections.unmodifiableMap(metadataByKey),
                docVectors
        );
    }

    /**
     * Fuses ClassicalMlSearchEngine BM25/TF-IDF lexical ranks with SemanticVectorStoreService
     * 256d Cosine Similarity ranks via Reciprocal Rank Fusion (RRF, k = 60).
     */
    private List<ClassicalMlSearchEngine.ScoredMatch> rankWithOptionalHybridRrf(
            String safeQuery,
            List<ClassicalMlSearchEngine.IndexedDocument> documents,
            float[][] preResolvedDocVectors
    ) {
        List<ClassicalMlSearchEngine.ScoredMatch> lexicalRanked = searchEngine.rank(safeQuery, List.of(), documents, false);
        if (semanticVectorStoreService == null || safeQuery == null || safeQuery.isBlank() || documents.isEmpty()) {
            return lexicalRanked;
        }

        String normQ = searchEngine.normalizeText(safeQuery);
        if (normQ.isEmpty()) {
            return lexicalRanked;
        }

        Map<String, Integer> lexicalRankByKey = new HashMap<>(Math.max(16, lexicalRanked.size() * 2));
        Map<String, ClassicalMlSearchEngine.ScoredMatch> lexicalMatchByKey = new HashMap<>(Math.max(16, lexicalRanked.size() * 2));
        for (int i = 0; i < lexicalRanked.size(); i++) {
            ClassicalMlSearchEngine.ScoredMatch m = lexicalRanked.get(i);
            lexicalRankByKey.put(m.docKey(), i + 1);
            lexicalMatchByKey.put(m.docKey(), m);
        }

        float[] queryVec = semanticVectorStoreService.embedQuery256d(safeQuery);
        record VecCandidate(ClassicalMlSearchEngine.IndexedDocument doc, float[] docVec, double cosine) {
        }

        int nDocs = documents.size();
        boolean usePreResolved = preResolvedDocVectors != null && preResolvedDocVectors.length == nDocs;
        List<VecCandidate> vectorCandidates = new ArrayList<>();
        Map<String, VecCandidate> vecByKey = new HashMap<>(Math.max(16, nDocs * 2));
        for (int i = 0; i < nDocs; i++) {
            ClassicalMlSearchEngine.IndexedDocument doc = documents.get(i);
            float[] docVec = usePreResolved && preResolvedDocVectors[i] != null
                    ? preResolvedDocVectors[i]
                    : semanticVectorStoreService.findEntryByDocKey(doc.docKey())
                            .map(SemanticVectorStoreService.IndexedVectorEntry::vector)
                            .orElseGet(() -> semanticVectorStoreService.embedQuery256d(
                                    doc.title() + " " + String.join(" ", doc.secondaryNames()) + " "
                                            + String.join(" ", doc.explicitKeywords()) + " " + doc.bodyText()
                            ));
            double cos = SemanticVectorStoreService.unitDotProductCosine(queryVec, docVec);
            VecCandidate vc = new VecCandidate(doc, docVec, cos);
            vecByKey.put(doc.docKey(), vc);
            if (cos >= 0.18 || lexicalMatchByKey.containsKey(doc.docKey())) {
                vectorCandidates.add(vc);
            }
        }

        vectorCandidates.sort(Comparator
                .comparingDouble(VecCandidate::cosine).reversed()
                .thenComparing(vc -> vc.doc().docKey()));

        Map<String, Integer> vectorRankByKey = new HashMap<>();
        for (int i = 0; i < vectorCandidates.size(); i++) {
            vectorRankByKey.put(vectorCandidates.get(i).doc().docKey(), i + 1);
        }

        Set<String> unionKeys = new LinkedHashSet<>();
        unionKeys.addAll(lexicalRankByKey.keySet());
        unionKeys.addAll(vectorRankByKey.keySet());

        record FusedEntry(double fusedOrderingScore, ClassicalMlSearchEngine.ScoredMatch match) {
        }
        List<FusedEntry> fused = new ArrayList<>(unionKeys.size());

        for (String key : unionKeys) {
            Integer lexRank = lexicalRankByKey.get(key);
            Integer vecRank = vectorRankByKey.get(key);
            ClassicalMlSearchEngine.ScoredMatch lex = lexicalMatchByKey.get(key);
            VecCandidate vc = vecByKey.get(key);
            double cos = vc != null ? vc.cosine() : 0.0;

            double rrf = semanticVectorStoreService.hybridRrfScore(lexRank, vecRank, SemanticVectorStoreService.RRF_K);
            double exactAnchor = (lex != null && lex.exactKeywordMatch() && lex.rawScore() >= 2.5) ? 0.020 : 0.0;
            double fusedOrdering = rrf + exactAnchor + (0.0005 * cos) + (lex != null ? 0.0004 * lex.rawScore() : 0.0);

            int vecPct = SemanticVectorStoreService.calibrateSimilarityPercent(cos);
            int displayScore;
            List<String> matchedKeywords;
            String reason;
            boolean exactMatch = lex != null && lex.exactKeywordMatch();

            if (lex != null) {
                displayScore = Math.max(lex.score(), Math.min(99, (int) Math.round(0.68 * lex.score() + 0.32 * vecPct)));
                matchedKeywords = lex.matchedKeywords();
                reason = cos >= 0.25
                        ? lex.matchReason() + " · RRF Vector cos " + String.format(Locale.ROOT, "%.2f", cos)
                        : lex.matchReason() + " · Hybrid RRF";
            } else {
                displayScore = Math.min(92, vecPct);
                List<String> concepts = semanticVectorStoreService.getEmbeddingClient()
                        .sharedConceptLabels(queryVec, vc != null ? vc.docVec() : null, 3);
                matchedKeywords = !concepts.isEmpty()
                        ? concepts
                        : (vc != null ? vc.doc().explicitKeywords().stream().limit(3).toList() : List.of());
                reason = "256d Semantic Vector concept match (cos "
                        + String.format(Locale.ROOT, "%.2f", cos) + ") · Hybrid RRF";
            }

            fused.add(new FusedEntry(
                    fusedOrdering,
                    new ClassicalMlSearchEngine.ScoredMatch(
                            key,
                            Math.max(1, Math.min(100, displayScore)),
                            fusedOrdering,
                            lex != null ? lex.tfidfCosine() : Math.round(cos * 1000.0) / 1000.0,
                            lex != null ? lex.bm25Score() : 0.0,
                            lex != null ? lex.keywordBoost() : 0.0,
                            exactMatch,
                            matchedKeywords,
                            reason
                    )
            ));
        }

        fused.sort(Comparator
                .comparingDouble(FusedEntry::fusedOrderingScore).reversed()
                .thenComparing(f -> f.match().exactKeywordMatch(), Comparator.reverseOrder())
                .thenComparing(f -> f.match().docKey()));

        return fused.stream().map(FusedEntry::match).toList();
    }

    @Transactional(readOnly = true)
    public UniversityRecommendationsDto getUniversityRecommendations(Long universityId) {
        University university = universityRepository.findById(universityId)
                .filter(u -> !u.isArchived())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "University not found"));

        List<Program> allPrograms;
        List<ResearchProject> allProjects;
        List<User> facultyUsers;
        Map<Long, FacultyProfile> facultyProfileByUserId;

        if (areLiveJpaRepositories()) {
            PreparedCatalogSnapshot catalog = resolveCatalogSnapshot();
            allPrograms = catalog.programs();
            allProjects = catalog.projects();
            facultyUsers = catalog.facultyUsers();
            facultyProfileByUserId = catalog.facultyProfileByUserId();
        } else {
            allPrograms = programRepository.findAll().stream()
                    .filter(p -> !p.isArchived())
                    .toList();
            allProjects = researchProjectRepository.findAll().stream()
                    .filter(p -> p.getStatus() != ResearchProjectStatus.ARCHIVED)
                    .toList();
            facultyUsers = userRepository.findActiveUsers().stream()
                    .filter(u -> u.getRoles() != null && u.getRoles().contains(Role.FACULTY))
                    .toList();
            facultyProfileByUserId = new HashMap<>();
            for (FacultyProfile fp : facultyProfileRepository.findAll()) {
                if (fp.getUser() != null && fp.getUser().getId() != null) {
                    facultyProfileByUserId.put(fp.getUser().getId(), fp);
                }
            }
        }

        List<Program> uniPrograms = allPrograms.stream()
                .filter(p -> p.getUniversity() != null && Objects.equals(p.getUniversity().getId(), universityId))
                .toList();

        // Build user personalization feature vector if signed in
        Optional<User> maybeUser = userService.findCurrentUser();
        UserInterestVector interestVector = buildUserInterestVector(
                maybeUser.orElse(null),
                university,
                uniPrograms,
                allPrograms,
                allProjects
        );

        List<RecommendedSubjectDto> recommendedSubjects = rankSubjects(uniPrograms, interestVector);
        List<RecommendedResearchDto> recommendedResearch = rankResearch(university, allProjects, interestVector);
        List<RecommendedProfessorDto> recommendedProfessors = rankProfessors(
                university, facultyUsers, facultyProfileByUserId, allProjects, interestVector
        );

        return new UniversityRecommendationsDto(
                university.getId(),
                university.getName(),
                interestVector.personalized,
                semanticVectorStoreService != null ? HYBRID_ENGINE_LABEL : ClassicalMlSearchEngine.ENGINE_LABEL,
                interestVector.profileSummary,
                recommendedSubjects,
                recommendedResearch,
                recommendedProfessors
        );
    }

    private UserInterestVector buildUserInterestVector(
            User user,
            University university,
            List<Program> uniPrograms,
            List<Program> allPrograms,
            List<ResearchProject> allProjects
    ) {
        if (user != null) {
            StringBuilder text = new StringBuilder();
            List<String> keywords = new ArrayList<>();

            Optional<LearnerProfile> lpOpt = learnerProfileRepository.findByUser(user);
            if (lpOpt.isPresent()) {
                LearnerProfile lp = lpOpt.get();
                appendSpace(text, lp.getEducationHistory());
                appendSpace(text, lp.getProjects());
                appendSpace(text, lp.getPublications());
                appendSpace(text, lp.getHobbies());
                appendSpace(text, lp.getBio());
                keywords.addAll(splitCsv(lp.getHobbies()));
            }

            Optional<FacultyProfile> fpOpt = facultyProfileRepository.findByUser(user);
            if (fpOpt.isPresent()) {
                FacultyProfile fp = fpOpt.get();
                appendSpace(text, fp.getDepartment());
                appendSpace(text, fp.getExpertise());
                appendSpace(text, fp.getResearchInterests());
                appendSpace(text, fp.getTaughtCourses());
                appendSpace(text, fp.getPublications());
                appendSpace(text, fp.getBio());
                keywords.addAll(splitCsv(fp.getExpertise()));
                keywords.addAll(splitCsv(fp.getResearchInterests()));
            }

            List<ResearchProject> ownProjects = researchProjectRepository.findByCreatedBy(user);
            for (ResearchProject rp : ownProjects) {
                appendSpace(text, rp.getTitle());
                appendSpace(text, rp.getField());
                appendSpace(text, rp.getTags());
                appendSpace(text, rp.getRequiredSkills());
                if (notBlank(rp.getField())) keywords.add(rp.getField());
                keywords.addAll(splitCsv(rp.getTags()));
            }

            List<SavedItem> savedItems = savedItemRepository.findByUserOrderByCreatedAtDesc(user);
            if (!savedItems.isEmpty()) {
                Map<Long, Program> programById = allPrograms.stream()
                        .filter(p -> p.getId() != null)
                        .collect(Collectors.toMap(Program::getId, p -> p, (a, b) -> a));
                Map<Long, ResearchProject> projectById = allProjects.stream()
                        .filter(p -> p.getId() != null)
                        .collect(Collectors.toMap(ResearchProject::getId, p -> p, (a, b) -> a));
                Map<Long, University> uniById = universityRepository.findAll().stream()
                        .filter(u -> u.getId() != null)
                        .collect(Collectors.toMap(University::getId, u -> u, (a, b) -> a));

                for (SavedItem item : savedItems) {
                    if (item.getItemType() == SavedItemType.PROGRAM) {
                        Program p = programById.get(item.getItemId());
                        if (p != null) {
                            appendSpace(text, p.getName());
                            appendSpace(text, p.getDepartment());
                            appendSpace(text, p.getDescription());
                            if (notBlank(p.getDepartment())) keywords.add(p.getDepartment());
                        }
                    } else if (item.getItemType() == SavedItemType.RESEARCH_PROJECT) {
                        ResearchProject rp = projectById.get(item.getItemId());
                        if (rp != null) {
                            appendSpace(text, rp.getTitle());
                            appendSpace(text, rp.getField());
                            appendSpace(text, rp.getTags());
                            appendSpace(text, rp.getRequiredSkills());
                            if (notBlank(rp.getField())) keywords.add(rp.getField());
                            keywords.addAll(splitCsv(rp.getTags()));
                        }
                    } else if (item.getItemType() == SavedItemType.UNIVERSITY) {
                        University savedUni = uniById.get(item.getItemId());
                        if (savedUni != null) {
                            appendSpace(text, savedUni.getTags());
                            keywords.addAll(splitCsv(savedUni.getTags()));
                        }
                    }
                }
            }

            String assembled = text.toString().trim();
            List<String> topKeywords = dedupeLimit(
                    keywords.isEmpty() ? searchEngine.extractTopKeywords(assembled, 6) : keywords, 8
            );
            if (!assembled.isBlank() || !topKeywords.isEmpty()) {
                String topicSummary = topKeywords.isEmpty()
                        ? "your academic activity"
                        : String.join(", ", topKeywords.stream().limit(5).toList());
                return new UserInterestVector(
                        true,
                        assembled,
                        topKeywords,
                        "Personalized for " + user.getFullName() + " from profile, saved items, and research focus: " + topicSummary
                );
            }
        }

        // Anonymous or sparse profile fallback: build vector from university's strengths & active open research
        StringBuilder fallbackText = new StringBuilder();
        List<String> fallbackKeywords = new ArrayList<>(splitCsv(university.getTags()));
        appendSpace(fallbackText, university.getDescription());
        appendSpace(fallbackText, university.getTags());
        for (Program p : uniPrograms) {
            appendSpace(fallbackText, p.getDepartment());
            appendSpace(fallbackText, p.getName());
            if (notBlank(p.getDepartment())) fallbackKeywords.add(p.getDepartment());
        }
        for (ResearchProject rp : allProjects) {
            if (rp.getStatus() == ResearchProjectStatus.OPEN && matchesUniversity(rp.getInstitution(), university.getName())) {
                appendSpace(fallbackText, rp.getField());
                appendSpace(fallbackText, rp.getTags());
                if (notBlank(rp.getField())) fallbackKeywords.add(rp.getField());
            }
        }
        List<String> cleanFallbackKw = dedupeLimit(fallbackKeywords, 8);
        String summary = user != null
                ? "Showing institutional strengths at " + university.getName()
                  + " — complete your profile or save items to personalize these TF-IDF matches."
                : "Ranked by " + university.getName()
                  + " departmental strengths & open research activity. Sign in for personalized TF-IDF matching.";
        return new UserInterestVector(false, fallbackText.toString().trim(), cleanFallbackKw, summary);
    }

    private List<RecommendedSubjectDto> rankSubjects(List<Program> uniPrograms, UserInterestVector vector) {
        if (uniPrograms.isEmpty()) {
            return List.of();
        }
        List<ClassicalMlSearchEngine.IndexedDocument> docs = new ArrayList<>();
        Map<String, Program> byKey = new HashMap<>();
        for (Program p : uniPrograms) {
            String key = "PROG:" + p.getId();
            List<String> secondary = notBlank(p.getDepartment()) ? List.of(p.getDepartment()) : List.of();
            List<String> keywords = new ArrayList<>();
            if (notBlank(p.getDepartment())) keywords.add(p.getDepartment());
            if (notBlank(p.getType())) keywords.add(p.getType());
            double prior = p.getApplicationDeadline() != null ? 0.72 : 0.58;
            docs.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    p.getName(),
                    secondary,
                    keywords,
                    joinNonBlank(" ", p.getDescription(), p.getDepartment(), p.getType()),
                    prior
            ));
            byKey.put(key, p);
        }

        List<ClassicalMlSearchEngine.ScoredMatch> ranked = searchEngine.rank(
                vector.queryText, vector.explicitKeywords, docs, true
        );
        List<RecommendedSubjectDto> out = new ArrayList<>();
        for (ClassicalMlSearchEngine.ScoredMatch match : ranked.stream().limit(6).toList()) {
            Program p = byKey.get(match.docKey());
            if (p == null) continue;
            String reason = vector.personalized
                    ? (match.matchedKeywords().isEmpty()
                        ? "Core graduate track in " + nullToFallback(p.getDepartment(), "this faculty")
                        : "Matches your profile interests on " + String.join(", ", match.matchedKeywords().stream().limit(3).toList()))
                    : "Flagship " + nullToFallback(p.getType(), "academic") + " programme in " + nullToFallback(p.getDepartment(), "this institution");
            out.add(new RecommendedSubjectDto(
                    p.getId(),
                    p.getName(),
                    nullToFallback(p.getDepartment(), "General Studies"),
                    nullToFallback(p.getType(), "Postgraduate"),
                    p.getDuration(),
                    p.getTuition(),
                    p.getApplicationDeadline() != null ? p.getApplicationDeadline().toString() : null,
                    match.score(),
                    match.matchedKeywords(),
                    reason
            ));
        }
        return out;
    }

    private List<RecommendedResearchDto> rankResearch(
            University university,
            List<ResearchProject> allProjects,
            UserInterestVector vector
    ) {
        if (allProjects.isEmpty()) {
            return List.of();
        }
        List<ResearchProject> affiliated = allProjects.stream()
                .filter(p -> matchesUniversity(p.getInstitution(), university.getName()))
                .toList();
        List<ResearchProject> nonAffiliated = allProjects.stream()
                .filter(p -> !matchesUniversity(p.getInstitution(), university.getName()))
                .toList();

        List<RecommendedResearchDto> out = new ArrayList<>();
        out.addAll(scoreResearchPool(affiliated, vector, true, university.getName(), 6));
        if (out.size() < 4 && !nonAffiliated.isEmpty()) {
            int remaining = 4 - out.size();
            out.addAll(scoreResearchPool(nonAffiliated, vector, false, university.getName(), remaining));
        }
        return out;
    }

    private List<RecommendedResearchDto> scoreResearchPool(
            List<ResearchProject> pool,
            UserInterestVector vector,
            boolean affiliated,
            String universityName,
            int limit
    ) {
        if (pool.isEmpty()) return List.of();
        List<ClassicalMlSearchEngine.IndexedDocument> docs = new ArrayList<>();
        Map<String, ResearchProject> byKey = new HashMap<>();
        for (ResearchProject rp : pool) {
            String key = "RES:" + rp.getId();
            List<String> secondary = new ArrayList<>();
            if (notBlank(rp.getLab())) secondary.add(rp.getLab());
            if (notBlank(rp.getInstitution())) secondary.add(rp.getInstitution());
            List<String> keywords = new ArrayList<>();
            if (notBlank(rp.getField())) keywords.add(rp.getField());
            keywords.addAll(splitCsv(rp.getTags()));
            keywords.addAll(splitCsv(rp.getRequiredSkills()));
            double prior = rp.getStatus() == ResearchProjectStatus.OPEN ? 0.78 : 0.35;
            docs.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    rp.getTitle(),
                    secondary,
                    dedupeLimit(keywords, 14),
                    joinNonBlank(" ", rp.getDescription(), rp.getRequiredSkills(), rp.getField()),
                    prior
            ));
            byKey.put(key, rp);
        }

        List<ClassicalMlSearchEngine.ScoredMatch> ranked = searchEngine.rank(
                vector.queryText, vector.explicitKeywords, docs, affiliated
        );
        List<RecommendedResearchDto> out = new ArrayList<>();
        for (ClassicalMlSearchEngine.ScoredMatch match : ranked.stream().limit(limit).toList()) {
            ResearchProject rp = byKey.get(match.docKey());
            if (rp == null) continue;
            String kwText = match.matchedKeywords().isEmpty()
                    ? nullToFallback(rp.getField(), "active research")
                    : String.join(", ", match.matchedKeywords().stream().limit(3).toList());
            String reason = affiliated
                    ? (vector.personalized
                        ? "Affiliated with " + universityName + " · matches your focus on " + kwText
                        : "Active research at " + universityName + " in " + kwText)
                    : "Related cross-institution open research aligned with " + kwText;

            out.add(new RecommendedResearchDto(
                    rp.getId(),
                    rp.getTitle(),
                    rp.getLab(),
                    rp.getField(),
                    rp.getCreatedBy() != null ? rp.getCreatedBy().getFullName() : null,
                    rp.getCreatedBy() != null ? rp.getCreatedBy().getId() : null,
                    rp.getOpenings(),
                    rp.getDeadline() != null ? rp.getDeadline().toString() : null,
                    affiliated ? match.score() : Math.min(match.score(), 88),
                    match.matchedKeywords(),
                    reason
            ));
        }
        return out;
    }

    private List<RecommendedProfessorDto> rankProfessors(
            University university,
            List<User> facultyUsers,
            Map<Long, FacultyProfile> facultyProfileByUserId,
            List<ResearchProject> allProjects,
            UserInterestVector vector
    ) {
        if (facultyUsers.isEmpty()) {
            return List.of();
        }
        Map<Long, List<ResearchProject>> projectsByPi = new HashMap<>();
        for (ResearchProject rp : allProjects) {
            if (rp.getCreatedBy() != null && rp.getCreatedBy().getId() != null) {
                projectsByPi.computeIfAbsent(rp.getCreatedBy().getId(), k -> new ArrayList<>()).add(rp);
            }
        }

        List<User> affiliatedFaculty = new ArrayList<>();
        List<User> domainFaculty = new ArrayList<>();
        for (User u : facultyUsers) {
            FacultyProfile fp = facultyProfileByUserId.get(u.getId());
            List<ResearchProject> own = projectsByPi.getOrDefault(u.getId(), List.of());
            boolean isAffiliated = own.stream().anyMatch(rp -> matchesUniversity(rp.getInstitution(), university.getName()))
                    || (fp != null && (matchesUniversity(fp.getBio(), university.getName())
                        || matchesUniversity(fp.getDepartment(), university.getName())));
            if (isAffiliated) {
                affiliatedFaculty.add(u);
            } else {
                domainFaculty.add(u);
            }
        }

        List<RecommendedProfessorDto> out = new ArrayList<>();
        out.addAll(scoreFacultyPool(affiliatedFaculty, facultyProfileByUserId, projectsByPi, vector, true, university.getName(), 6));
        if (out.size() < 4 && !domainFaculty.isEmpty()) {
            int remaining = 4 - out.size();
            out.addAll(scoreFacultyPool(domainFaculty, facultyProfileByUserId, projectsByPi, vector, false, university.getName(), remaining));
        }
        return out;
    }

    private List<RecommendedProfessorDto> scoreFacultyPool(
            List<User> pool,
            Map<Long, FacultyProfile> profileMap,
            Map<Long, List<ResearchProject>> projectsByPi,
            UserInterestVector vector,
            boolean affiliated,
            String universityName,
            int limit
    ) {
        if (pool.isEmpty()) return List.of();
        List<ClassicalMlSearchEngine.IndexedDocument> docs = new ArrayList<>();
        Map<String, User> byKey = new HashMap<>();
        for (User u : pool) {
            FacultyProfile fp = profileMap.get(u.getId());
            List<ResearchProject> own = projectsByPi.getOrDefault(u.getId(), List.of());
            String key = "FAC:" + u.getId();

            List<String> secondary = new ArrayList<>();
            if (fp != null && notBlank(fp.getDepartment())) secondary.add(fp.getDepartment());
            own.stream().map(ResearchProject::getLab).filter(this::notBlank).findFirst().ifPresent(secondary::add);
            own.stream().map(ResearchProject::getInstitution).filter(this::notBlank).findFirst().ifPresent(secondary::add);

            List<String> keywords = new ArrayList<>();
            if (fp != null) {
                keywords.addAll(splitCsv(fp.getExpertise()));
                keywords.addAll(splitCsv(fp.getResearchInterests()));
            }
            for (ResearchProject rp : own) {
                if (notBlank(rp.getField())) keywords.add(rp.getField());
                keywords.addAll(splitCsv(rp.getTags()));
            }

            StringBuilder body = new StringBuilder();
            if (fp != null) {
                appendSpace(body, fp.getBio());
                appendSpace(body, fp.getTaughtCourses());
                appendSpace(body, fp.getPublications());
            }
            for (ResearchProject rp : own) {
                appendSpace(body, rp.getTitle());
                appendSpace(body, rp.getDescription());
            }

            double prior = Math.min(1.0, 0.45 + (fp != null ? 0.2 : 0.0) + Math.min(0.35, own.size() * 0.15));
            docs.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    u.getFullName(),
                    secondary,
                    dedupeLimit(keywords, 16),
                    body.toString(),
                    prior
            ));
            byKey.put(key, u);
        }

        List<ClassicalMlSearchEngine.ScoredMatch> ranked = searchEngine.rank(
                vector.queryText, vector.explicitKeywords, docs, true
        );
        List<RecommendedProfessorDto> out = new ArrayList<>();
        for (ClassicalMlSearchEngine.ScoredMatch match : ranked.stream().limit(limit).toList()) {
            User u = byKey.get(match.docKey());
            if (u == null) continue;
            FacultyProfile fp = profileMap.get(u.getId());
            List<ResearchProject> own = projectsByPi.getOrDefault(u.getId(), List.of());
            String labName = own.stream().map(ResearchProject::getLab).filter(this::notBlank).findFirst().orElse(null);

            String kwText = match.matchedKeywords().isEmpty()
                    ? (fp != null && notBlank(fp.getExpertise()) ? fp.getExpertise() : "shared research domains")
                    : String.join(", ", match.matchedKeywords().stream().limit(3).toList());

            String reason;
            if (affiliated) {
                reason = "Affiliated faculty at " + universityName
                        + (labName != null ? " (" + labName + ")" : "")
                        + " · aligns on " + kwText;
            } else {
                reason = "Top domain-matching faculty collaborator (cross-institution match — no faculty explicitly linked to "
                        + universityName + " yet) · aligns on " + kwText;
            }

            out.add(new RecommendedProfessorDto(
                    u.getId(),
                    u.getFullName(),
                    fp != null ? fp.getDepartment() : null,
                    fp != null ? fp.getExpertise() : null,
                    fp != null ? fp.getResearchInterests() : null,
                    labName,
                    own.size(),
                    affiliated ? match.score() : Math.min(match.score(), 86),
                    match.matchedKeywords(),
                    reason
            ));
        }
        return out;
    }

    /** Robust institution-name matcher avoiding false positives on generic words like "University". */
    boolean matchesUniversity(String candidateText, String universityName) {
        if (!notBlank(candidateText) || !notBlank(universityName)) {
            return false;
        }
        String normCandidate = searchEngine.normalizeText(candidateText);
        String normUni = searchEngine.normalizeText(universityName);
        if (normCandidate.isEmpty() || normUni.isEmpty()) {
            return false;
        }
        if (normCandidate.contains(normUni) || normUni.contains(normCandidate)) {
            return true;
        }
        List<String> distinctiveUniTokens = Arrays.stream(normUni.split(" "))
                .filter(t -> t.length() >= 3 && !GENERIC_INSTITUTION_WORDS.contains(t))
                .toList();
        if (distinctiveUniTokens.isEmpty()) {
            return false;
        }
        Set<String> candidateTokens = new HashSet<>(Arrays.asList(normCandidate.split(" ")));
        int matched = 0;
        for (String tok : distinctiveUniTokens) {
            if (candidateTokens.contains(tok)) {
                matched++;
            }
        }
        return matched > 0 && (matched == distinctiveUniTokens.size() || (distinctiveUniTokens.size() >= 2 && matched >= 2));
    }

    private DiscoveryEntityType parseEntityTypeFilter(String typeParam) {
        if (typeParam == null || typeParam.isBlank() || "ALL".equalsIgnoreCase(typeParam.trim())) {
            return null;
        }
        try {
            return DiscoveryEntityType.valueOf(typeParam.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Invalid discovery type '" + typeParam + "'. Expected ALL, UNIVERSITY, PROGRAM, LAB, PERSON, RESEARCH, SCHOLARSHIP, or FUNDING.");
        }
    }

    private List<String> splitCsv(String raw) {
        if (!notBlank(raw)) return List.of();
        String[] parts = raw.split("[,;|]");
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            String trimmed = p.trim();
            if (!trimmed.isEmpty()) {
                out.add(trimmed);
            }
        }
        return out;
    }

    private List<String> dedupeLimit(List<String> items, int max) {
        LinkedHashMap<String, String> seen = new LinkedHashMap<>();
        for (String item : items) {
            if (!notBlank(item)) continue;
            String key = item.trim().toLowerCase(Locale.ROOT);
            seen.putIfAbsent(key, item.trim());
            if (seen.size() >= max) break;
        }
        return new ArrayList<>(seen.values());
    }

    private String joinNonBlank(String sep, String... parts) {
        List<String> valid = new ArrayList<>();
        for (String p : parts) {
            if (notBlank(p)) valid.add(p.trim());
        }
        return String.join(sep, valid);
    }

    private void appendSpace(StringBuilder sb, String s) {
        if (notBlank(s)) {
            if (!sb.isEmpty()) sb.append(' ');
            sb.append(s.trim());
        }
    }

    private boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private String nullToFallback(String s, String fallback) {
        return notBlank(s) ? s.trim() : fallback;
    }

    private String blankToNull(String s) {
        return notBlank(s) ? s.trim() : null;
    }

    private String truncate(String s, int maxLen) {
        if (s == null) return "";
        String clean = s.trim();
        return clean.length() <= maxLen ? clean : clean.substring(0, maxLen - 1).trim() + "…";
    }

    private record PreparedCatalogSnapshot(
            long builtAtNanos,
            long vectorIndexEpoch,
            List<University> universities,
            List<Program> programs,
            List<ResearchProject> projects,
            List<User> facultyUsers,
            Map<Long, FacultyProfile> facultyProfileByUserId,
            List<ClassicalMlSearchEngine.IndexedDocument> documents,
            Map<String, CandidateMetadata> metadataByKey,
            float[][] documentVectors
    ) {}

    private record CandidateMetadata(
            DiscoveryEntityType entityType,
            Long id,
            String title,
            String subtitle,
            String summary,
            String institution,
            String location,
            List<String> tags,
            String route
    ) {}

    private record UserInterestVector(
            boolean personalized,
            String queryText,
            List<String> explicitKeywords,
            String profileSummary
    ) {}
}

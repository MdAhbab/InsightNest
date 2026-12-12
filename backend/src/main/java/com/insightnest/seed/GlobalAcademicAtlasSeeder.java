package com.insightnest.seed;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.faculty.FacultyMaterialType;
import com.insightnest.funding.DisclosureTier;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.publishing.VenueType;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fast, idempotent batch seeder for InsightNest's regional real-world academic atlas packs
 * ({@code seed/atlas_west_eu.json} and {@code seed/atlas_asia_oceania_bd.json}).
 *
 * <p>Pre-fetches existing rows into in-memory lookup maps once, backfills missing
 * {@code departments}, {@code applicationProcedure}, {@code officialUrl}, and DOI metadata
 * onto pre-existing records, hashes the seeded faculty password at most once per run,
 * and persists new entities via batched {@code saveAll(...)} calls.
 */
@Component
@Order(20)
public class GlobalAcademicAtlasSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(GlobalAcademicAtlasSeeder.class);

    public static final List<String> DEFAULT_ATLAS_RESOURCES = List.of(
            "seed/atlas_west_eu.json",
            "seed/atlas_asia_oceania_bd.json"
    );

    private static final Pattern NUMBER_PATTERN = Pattern.compile("(\\d+(?:\\.\\d+)?)");
    private static final Pattern CURRENCY_CODE_PATTERN = Pattern.compile("([A-Za-z]{3})");

    private static final String DEFAULT_CAMPAIGN_IMAGE =
            "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=1200&q=80";

    private final UniversityRepository universityRepository;
    private final ProgramRepository programRepository;
    private final ScholarshipRepository scholarshipRepository;
    private final UserRepository userRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final UserProfileRepository userProfileRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final FacultyMaterialRepository facultyMaterialRepository;
    private final AcademicVenueRepository academicVenueRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectMapper objectMapper;

    public GlobalAcademicAtlasSeeder(
            UniversityRepository universityRepository,
            ProgramRepository programRepository,
            ScholarshipRepository scholarshipRepository,
            UserRepository userRepository,
            FacultyProfileRepository facultyProfileRepository,
            UserProfileRepository userProfileRepository,
            ResearchProjectRepository researchProjectRepository,
            FacultyMaterialRepository facultyMaterialRepository,
            AcademicVenueRepository academicVenueRepository,
            FundingCampaignRepository fundingCampaignRepository,
            PasswordEncoder passwordEncoder,
            ObjectMapper objectMapper
    ) {
        this.universityRepository = universityRepository;
        this.programRepository = programRepository;
        this.scholarshipRepository = scholarshipRepository;
        this.userRepository = userRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.userProfileRepository = userProfileRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.facultyMaterialRepository = facultyMaterialRepository;
        this.academicVenueRepository = academicVenueRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.passwordEncoder = passwordEncoder;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    public record SeedSummary(
            int packsLoaded,
            int universitiesInserted,
            int universitiesBackfilled,
            int programsInserted,
            int programsBackfilled,
            int scholarshipsInserted,
            int scholarshipsBackfilled,
            int facultyUsersInserted,
            int facultyProfilesInserted,
            int userProfilesInserted,
            int researchProjectsInserted,
            int facultyMaterialsInserted,
            int facultyMaterialsBackfilled,
            int academicVenuesInserted,
            int fundingCampaignsInserted
    ) {
        public int totalInserted() {
            return universitiesInserted + programsInserted + scholarshipsInserted
                    + facultyUsersInserted + researchProjectsInserted
                    + facultyMaterialsInserted + academicVenuesInserted + fundingCampaignsInserted;
        }
    }

    @Override
    @Transactional
    public void run(String... args) {
        long startNs = System.nanoTime();
        SeedSummary summary = seedFromResources(DEFAULT_ATLAS_RESOURCES);
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
        log.info(
                "GlobalAcademicAtlasSeeder completed in {} ms (packs={}, +unis={}/backfilled={}, +progs={}/backfilled={}, "
                        + "+schol={}/backfilled={}, +faculty={}, +projects={}, +materials={}/backfilled={}, +venues={}, +campaigns={}).",
                elapsedMs,
                summary.packsLoaded(),
                summary.universitiesInserted(),
                summary.universitiesBackfilled(),
                summary.programsInserted(),
                summary.programsBackfilled(),
                summary.scholarshipsInserted(),
                summary.scholarshipsBackfilled(),
                summary.facultyUsersInserted(),
                summary.researchProjectsInserted(),
                summary.facultyMaterialsInserted(),
                summary.facultyMaterialsBackfilled(),
                summary.academicVenuesInserted(),
                summary.fundingCampaignsInserted()
        );
    }

    @Transactional
    public SeedSummary seedFromResources(List<String> resourcePaths) {
        List<AtlasSeedSchema> packs = new ArrayList<>();
        if (resourcePaths != null) {
            for (String path : resourcePaths) {
                if (isBlank(path)) {
                    continue;
                }
                ClassPathResource resource = new ClassPathResource(path);
                if (!resource.exists()) {
                    log.info("GlobalAcademicAtlasSeeder: classpath resource '{}' not found; skipping cleanly.", path);
                    continue;
                }
                try (InputStream in = resource.getInputStream()) {
                    AtlasSeedSchema pack = objectMapper.readValue(in, AtlasSeedSchema.class);
                    if (pack != null) {
                        packs.add(pack);
                        log.info("GlobalAcademicAtlasSeeder: loaded atlas pack '{}' from '{}'.",
                                pack.regionPackName(), path);
                    }
                } catch (IOException ex) {
                    log.error("GlobalAcademicAtlasSeeder: failed to parse atlas resource '{}': {}", path, ex.getMessage());
                    throw new IllegalStateException("Failed to load atlas seed resource: " + path, ex);
                }
            }
        }
        if (packs.isEmpty()) {
            return new SeedSummary(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        }
        return seedPacks(packs);
    }

    @Transactional
    public SeedSummary seedPacks(List<AtlasSeedSchema> packs) {
        if (packs == null || packs.isEmpty()) {
            return new SeedSummary(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
        }

        // 1. Pre-fetch all existing rows into O(1) lookup maps ONCE
        Map<String, University> universitiesByName = new HashMap<>();
        for (University u : safeList(universityRepository.findAll())) {
            if (hasText(u.getName())) {
                universitiesByName.putIfAbsent(normalize(u.getName()), u);
            }
        }

        Map<String, Program> programsByKey = new HashMap<>();
        for (Program p : safeList(programRepository.findAll())) {
            String uniName = p.getUniversity() != null ? p.getUniversity().getName() : "";
            if (hasText(p.getName())) {
                programsByKey.putIfAbsent(compositeKey(uniName, p.getName()), p);
            }
        }

        Map<String, Scholarship> scholarshipsByTitle = new HashMap<>();
        for (Scholarship s : safeList(scholarshipRepository.findAll())) {
            if (hasText(s.getTitle())) {
                scholarshipsByTitle.putIfAbsent(normalize(s.getTitle()), s);
            }
        }

        Map<String, User> usersByEmail = new HashMap<>();
        for (User u : safeList(userRepository.findAll())) {
            if (hasText(u.getEmail())) {
                usersByEmail.putIfAbsent(normalize(u.getEmail()), u);
            }
        }

        Set<String> facultyProfileEmails = new HashSet<>();
        Set<Long> facultyProfileUserIds = new HashSet<>();
        for (FacultyProfile fp : safeList(facultyProfileRepository.findAll())) {
            if (fp.getUser() != null) {
                if (fp.getUser().getId() != null) {
                    facultyProfileUserIds.add(fp.getUser().getId());
                }
                if (hasText(fp.getUser().getEmail())) {
                    facultyProfileEmails.add(normalize(fp.getUser().getEmail()));
                }
            }
        }

        Set<String> userProfileEmails = new HashSet<>();
        Set<Long> userProfileUserIds = new HashSet<>();
        for (UserProfile up : safeList(userProfileRepository.findAll())) {
            if (up.getUser() != null) {
                if (up.getUser().getId() != null) {
                    userProfileUserIds.add(up.getUser().getId());
                }
                if (hasText(up.getUser().getEmail())) {
                    userProfileEmails.add(normalize(up.getUser().getEmail()));
                }
            }
        }

        Map<String, ResearchProject> projectsByTitle = new HashMap<>();
        Map<String, ResearchProject> firstProjectByPiEmail = new HashMap<>();
        for (ResearchProject rp : safeList(researchProjectRepository.findAll())) {
            if (hasText(rp.getTitle())) {
                projectsByTitle.putIfAbsent(normalize(rp.getTitle()), rp);
            }
            if (rp.getCreatedBy() != null && hasText(rp.getCreatedBy().getEmail())) {
                firstProjectByPiEmail.putIfAbsent(normalize(rp.getCreatedBy().getEmail()), rp);
            }
        }

        Map<String, FacultyMaterial> materialsByKey = new HashMap<>();
        Map<String, Integer> nextMaterialOrderByEmail = new HashMap<>();
        for (FacultyMaterial fm : safeList(facultyMaterialRepository.findAll())) {
            if (fm.getFaculty() != null && hasText(fm.getFaculty().getEmail()) && hasText(fm.getTitle())) {
                String emailKey = normalize(fm.getFaculty().getEmail());
                materialsByKey.putIfAbsent(compositeKey(emailKey, fm.getTitle()), fm);
                int order = fm.getDisplayOrder() != null ? fm.getDisplayOrder() : 0;
                nextMaterialOrderByEmail.merge(emailKey, order + 1, Math::max);
            }
        }

        Map<String, AcademicVenue> venuesByName = new HashMap<>();
        for (AcademicVenue av : safeList(academicVenueRepository.findAll())) {
            if (hasText(av.getName())) {
                venuesByName.putIfAbsent(normalize(av.getName()), av);
            }
        }

        Map<String, FundingCampaign> campaignsByTitle = new HashMap<>();
        for (FundingCampaign fc : safeList(fundingCampaignRepository.findAll())) {
            if (hasText(fc.getTitle())) {
                campaignsByTitle.putIfAbsent(normalize(fc.getTitle()), fc);
            }
        }

        // 2. Stage 1: Universities (insert + backfill)
        List<University> newUniversities = new ArrayList<>();
        Set<University> updatedUniversities = new LinkedHashSet<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.UniversitySeed seed : safeList(pack.universities())) {
                if (seed == null || isBlank(seed.name())) {
                    continue;
                }
                String key = normalize(seed.name());
                University existing = universitiesByName.get(key);
                String joinedDepts = joinDepartments(seed.topDepartments());
                String joinedTags = joinTags(seed.tags());

                if (existing != null) {
                    boolean changed = false;
                    if (isBlank(existing.getDepartments()) && hasText(joinedDepts)) {
                        existing.setDepartments(joinedDepts);
                        changed = true;
                    }
                    if (isBlank(existing.getTags()) && hasText(joinedTags)) {
                        existing.setTags(truncate(joinedTags, 255));
                        changed = true;
                    }
                    if (isBlank(existing.getWebsite()) && hasText(seed.website())) {
                        existing.setWebsite(truncate(seed.website().trim(), 255));
                        changed = true;
                    }
                    if (isBlank(existing.getImageUrl()) && hasText(seed.imageUrl())) {
                        existing.setImageUrl(truncate(seed.imageUrl().trim(), 1000));
                        changed = true;
                    }
                    if (isBlank(existing.getDescription()) && hasText(seed.description())) {
                        existing.setDescription(seed.description().trim());
                        changed = true;
                    }
                    if (existing.getRanking() == null && seed.ranking() != null) {
                        existing.setRanking(seed.ranking());
                        changed = true;
                    }
                    if (existing.getFoundedYear() == null && seed.foundedYear() != null) {
                        existing.setFoundedYear(seed.foundedYear());
                        changed = true;
                    }
                    if (existing.getStudentCount() == null && seed.studentCount() != null) {
                        existing.setStudentCount(seed.studentCount());
                        changed = true;
                    }
                    if (changed) {
                        updatedUniversities.add(existing);
                    }
                    continue;
                }

                University uni = new University();
                uni.setName(truncate(seed.name().trim(), 255));
                uni.setCountry(truncate(trimOrNull(seed.country()), 255));
                uni.setCity(truncate(trimOrNull(seed.city()), 255));
                uni.setRanking(seed.ranking());
                uni.setFoundedYear(seed.foundedYear());
                uni.setStudentCount(seed.studentCount());
                uni.setWebsite(truncate(trimOrNull(seed.website()), 255));
                uni.setImageUrl(truncate(trimOrNull(seed.imageUrl()), 1000));
                uni.setDescription(trimOrNull(seed.description()));
                uni.setTags(truncate(joinedTags, 255));
                uni.setDepartments(joinedDepts);
                uni.setArchived(false);

                newUniversities.add(uni);
                universitiesByName.put(key, uni);
            }
        }

        if (!newUniversities.isEmpty()) {
            List<University> savedUnis = safeList(universityRepository.saveAll(newUniversities));
            for (University saved : savedUnis) {
                if (hasText(saved.getName())) {
                    universitiesByName.put(normalize(saved.getName()), saved);
                }
            }
        }
        if (!updatedUniversities.isEmpty()) {
            universityRepository.saveAll(updatedUniversities);
        }

        // 3. Stage 2: Programs (insert + backfill)
        List<Program> newPrograms = new ArrayList<>();
        Set<Program> updatedPrograms = new LinkedHashSet<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.ProgramSeed seed : safeList(pack.programs())) {
                if (seed == null || isBlank(seed.name()) || isBlank(seed.universityName())) {
                    continue;
                }
                University uni = universitiesByName.get(normalize(seed.universityName()));
                if (uni == null) {
                    log.debug("GlobalAcademicAtlasSeeder: skipping program '{}' because university '{}' was not found.",
                            seed.name(), seed.universityName());
                    continue;
                }
                String key = compositeKey(uni.getName(), seed.name());
                Program existing = programsByKey.get(key);
                if (existing != null) {
                    boolean changed = false;
                    if (isBlank(existing.getApplicationProcedure()) && hasText(seed.applicationProcedure())) {
                        existing.setApplicationProcedure(seed.applicationProcedure().trim());
                        changed = true;
                    }
                    if (isBlank(existing.getOfficialUrl()) && hasText(seed.officialUrl())) {
                        existing.setOfficialUrl(truncate(seed.officialUrl().trim(), 1000));
                        changed = true;
                    }
                    if (isBlank(existing.getImageUrl()) && hasText(seed.imageUrl())) {
                        existing.setImageUrl(truncate(seed.imageUrl().trim(), 1000));
                        changed = true;
                    }
                    if (changed) {
                        updatedPrograms.add(existing);
                    }
                    continue;
                }

                Program prog = new Program();
                prog.setUniversity(uni);
                prog.setName(truncate(seed.name().trim(), 255));
                prog.setType(truncate(trimOrNull(seed.type()), 255));
                prog.setDepartment(truncate(trimOrNull(seed.department()), 255));
                prog.setDuration(truncate(trimOrNull(seed.duration()), 255));
                prog.setTuition(truncate(trimOrNull(seed.tuition()), 255));
                prog.setApplicationDeadline(parseDateOrNull(seed.applicationDeadline()));
                prog.setOfficialUrl(truncate(trimOrNull(seed.officialUrl()), 1000));
                prog.setImageUrl(truncate(trimOrNull(seed.imageUrl()), 1000));
                prog.setDescription(trimOrNull(seed.description()));
                prog.setApplicationProcedure(trimOrNull(seed.applicationProcedure()));
                prog.setArchived(false);

                newPrograms.add(prog);
                programsByKey.put(key, prog);
            }
        }

        if (!newPrograms.isEmpty()) {
            programRepository.saveAll(newPrograms);
        }
        if (!updatedPrograms.isEmpty()) {
            programRepository.saveAll(updatedPrograms);
        }

        // 4. Stage 3: Scholarships (insert + backfill)
        List<Scholarship> newScholarships = new ArrayList<>();
        Set<Scholarship> updatedScholarships = new LinkedHashSet<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.ScholarshipSeed seed : safeList(pack.scholarships())) {
                if (seed == null || isBlank(seed.title())) {
                    continue;
                }
                String key = normalize(seed.title());
                Scholarship existing = scholarshipsByTitle.get(key);
                if (existing != null) {
                    boolean changed = false;
                    if (isBlank(existing.getApplicationProcedure()) && hasText(seed.applicationProcedure())) {
                        existing.setApplicationProcedure(seed.applicationProcedure().trim());
                        changed = true;
                    }
                    if (isBlank(existing.getOfficialUrl()) && hasText(seed.officialUrl())) {
                        existing.setOfficialUrl(truncate(seed.officialUrl().trim(), 1000));
                        changed = true;
                    }
                    if (isBlank(existing.getEligibility()) && hasText(seed.eligibility())) {
                        existing.setEligibility(seed.eligibility().trim());
                        changed = true;
                    }
                    if (isBlank(existing.getImageUrl()) && hasText(seed.imageUrl())) {
                        existing.setImageUrl(truncate(seed.imageUrl().trim(), 1000));
                        changed = true;
                    }
                    if (changed) {
                        updatedScholarships.add(existing);
                    }
                    continue;
                }

                Scholarship s = new Scholarship();
                s.setTitle(truncate(seed.title().trim(), 255));
                s.setFunder(truncate(trimOrNull(seed.funder()), 255));
                s.setRegion(truncate(trimOrNull(seed.region()), 255));
                s.setLevel(truncate(trimOrNull(seed.level()), 255));
                if (seed.amount() != null) {
                    s.setAmount(seed.amount().setScale(2, RoundingMode.HALF_UP));
                }
                s.setCurrency(normalizeCurrency(seed.currency()));
                s.setDeadline(parseDateOrNull(seed.deadline()));
                s.setOfficialUrl(truncate(trimOrNull(seed.officialUrl()), 1000));
                s.setImageUrl(truncate(trimOrNull(seed.imageUrl()), 1000));
                s.setDescription(trimOrNull(seed.description()));
                s.setEligibility(trimOrNull(seed.eligibility()));
                s.setApplicationProcedure(trimOrNull(seed.applicationProcedure()));
                s.setArchived(false);

                newScholarships.add(s);
                scholarshipsByTitle.put(key, s);
            }
        }

        if (!newScholarships.isEmpty()) {
            scholarshipRepository.saveAll(newScholarships);
        }
        if (!updatedScholarships.isEmpty()) {
            scholarshipRepository.saveAll(updatedScholarships);
        }

        // 5. Stage 4: Faculty Users + FacultyProfile + UserProfile (hash BCrypt ONCE per run!)
        String encodedFacultyPassword = null;
        List<User> newFacultyUsers = new ArrayList<>();
        Map<String, AtlasSeedSchema.FacultySeed> facultySeedByEmail = new LinkedHashMap<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.FacultySeed seed : safeList(pack.faculty())) {
                if (seed == null || isBlank(seed.email()) || isBlank(seed.fullName())) {
                    continue;
                }
                String emailKey = normalize(seed.email());
                facultySeedByEmail.putIfAbsent(emailKey, seed);
                if (usersByEmail.containsKey(emailKey)) {
                    continue;
                }
                if (encodedFacultyPassword == null) {
                    String rawPass = "AtlasFaculty#" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
                    encodedFacultyPassword = passwordEncoder.encode(rawPass);
                }
                User user = new User();
                user.setFullName(truncate(seed.fullName().trim(), 255));
                user.setEmail(emailKey);
                user.setPassword(encodedFacultyPassword);
                user.setRoles(new HashSet<>(Set.of(Role.FACULTY)));
                user.setEnabled(true);
                user.setSuspended(false);

                newFacultyUsers.add(user);
                usersByEmail.put(emailKey, user);
            }
        }

        if (!newFacultyUsers.isEmpty()) {
            List<User> savedUsers = safeList(userRepository.saveAll(newFacultyUsers));
            for (User saved : savedUsers) {
                if (hasText(saved.getEmail())) {
                    usersByEmail.put(normalize(saved.getEmail()), saved);
                }
            }
        }

        List<FacultyProfile> newFacultyProfiles = new ArrayList<>();
        List<UserProfile> newUserProfiles = new ArrayList<>();

        for (Map.Entry<String, AtlasSeedSchema.FacultySeed> entry : facultySeedByEmail.entrySet()) {
            String emailKey = entry.getKey();
            AtlasSeedSchema.FacultySeed seed = entry.getValue();
            User user = usersByEmail.get(emailKey);
            if (user == null) {
                continue;
            }
            Long userId = user.getId();

            boolean hasFacultyProfile = facultyProfileEmails.contains(emailKey)
                    || (userId != null && facultyProfileUserIds.contains(userId));
            if (!hasFacultyProfile) {
                FacultyProfile fp = new FacultyProfile();
                fp.setUser(user);
                fp.setExpertise(truncate(trimOrNull(seed.expertise()), 255));
                fp.setResearchInterests(trimOrNull(seed.researchInterests()));
                fp.setDepartment(truncate(trimOrNull(seed.department()), 255));
                fp.setWebsite(truncate(trimOrNull(seed.websiteUrl()), 255));
                fp.setTaughtCourses(trimOrNull(seed.taughtCourses()));
                fp.setPublications(trimOrNull(seed.publications()));
                fp.setBio(trimOrNull(seed.bio()));
                newFacultyProfiles.add(fp);
                facultyProfileEmails.add(emailKey);
                if (userId != null) {
                    facultyProfileUserIds.add(userId);
                }
            }

            boolean hasUserProfile = userProfileEmails.contains(emailKey)
                    || (userId != null && userProfileUserIds.contains(userId));
            if (!hasUserProfile) {
                UserProfile up = new UserProfile();
                up.setUser(user);
                up.setAcademicTitle(truncate(trimOrNull(seed.academicTitle()), 120));
                up.setInstitution(truncate(trimOrNull(seed.institution()), 255));
                up.setDepartment(truncate(trimOrNull(seed.department()), 255));
                up.setOrcidId(truncate(trimOrNull(seed.orcidId()), 40));
                up.setHIndex(seed.hIndex());
                up.setCitationsCount(seed.citationsCount());
                up.setAcceptingStudents(seed.acceptingStudents());
                up.setIntakeNote(truncate(trimOrNull(seed.intakeNote()), 500));
                up.setOfficeHours(truncate(trimOrNull(seed.officeHours()), 255));
                up.setWebsiteUrl(truncate(trimOrNull(seed.websiteUrl()), 500));
                up.setBio(trimOrNull(seed.bio()));
                newUserProfiles.add(up);
                userProfileEmails.add(emailKey);
                if (userId != null) {
                    userProfileUserIds.add(userId);
                }
            }
        }

        if (!newFacultyProfiles.isEmpty()) {
            facultyProfileRepository.saveAll(newFacultyProfiles);
        }
        if (!newUserProfiles.isEmpty()) {
            userProfileRepository.saveAll(newUserProfiles);
        }

        // 6. Stage 5: Research Projects
        List<ResearchProject> newProjects = new ArrayList<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.ResearchProjectSeed seed : safeList(pack.researchProjects())) {
                if (seed == null || isBlank(seed.title())) {
                    continue;
                }
                String titleKey = normalize(seed.title());
                if (projectsByTitle.containsKey(titleKey)) {
                    continue;
                }
                User pi = hasText(seed.piEmail()) ? usersByEmail.get(normalize(seed.piEmail())) : null;
                if (pi == null) {
                    log.debug("GlobalAcademicAtlasSeeder: skipping research project '{}' (PI '{}' not found).",
                            seed.title(), seed.piEmail());
                    continue;
                }

                ResearchProject rp = new ResearchProject();
                rp.setCreatedBy(pi);
                rp.setTitle(truncate(seed.title().trim(), 255));
                rp.setLab(truncate(trimOrNull(seed.lab()), 255));
                rp.setInstitution(truncate(trimOrNull(seed.institution()), 255));
                rp.setField(truncate(trimOrNull(seed.field()), 255));
                rp.setOpenings(seed.openings() != null && seed.openings() > 0 ? seed.openings() : 1);
                rp.setDeadline(parseDateOrNull(seed.deadline()));
                rp.setRequiredSkills(truncate(trimOrNull(seed.requiredSkills()), 255));
                rp.setTags(truncate(trimOrNull(seed.tags()), 255));
                rp.setImageUrl(truncate(trimOrNull(seed.imageUrl()), 1000));
                rp.setDescription(trimOrNull(seed.description()));
                rp.setStatus(ResearchProjectStatus.OPEN);

                newProjects.add(rp);
                projectsByTitle.put(titleKey, rp);
                firstProjectByPiEmail.putIfAbsent(normalize(pi.getEmail()), rp);
            }
        }

        if (!newProjects.isEmpty()) {
            List<ResearchProject> savedProjects = safeList(researchProjectRepository.saveAll(newProjects));
            for (ResearchProject saved : savedProjects) {
                if (hasText(saved.getTitle())) {
                    projectsByTitle.put(normalize(saved.getTitle()), saved);
                }
                if (saved.getCreatedBy() != null && hasText(saved.getCreatedBy().getEmail())) {
                    firstProjectByPiEmail.putIfAbsent(normalize(saved.getCreatedBy().getEmail()), saved);
                }
            }
        }

        // 7. Stage 6: Faculty Materials (Copyright-safe DOI + Abstract + privateSectionDigest)
        List<FacultyMaterial> newMaterials = new ArrayList<>();
        Set<FacultyMaterial> updatedMaterials = new LinkedHashSet<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.FacultyMaterialSeed seed : safeList(pack.facultyMaterials())) {
                if (seed == null || isBlank(seed.title()) || isBlank(seed.facultyEmail())) {
                    continue;
                }
                String emailKey = normalize(seed.facultyEmail());
                User faculty = usersByEmail.get(emailKey);
                if (faculty == null) {
                    log.debug("GlobalAcademicAtlasSeeder: skipping material '{}' (faculty '{}' not found).",
                            seed.title(), seed.facultyEmail());
                    continue;
                }
                String key = compositeKey(emailKey, seed.title());
                String outlineJson = serializeStringList(seed.sectionOutline());
                String doi = truncate(trimOrNull(seed.doi()), 180);
                String externalUrl = resolveMaterialExternalUrl(seed.externalUrl(), doi);

                FacultyMaterial existing = materialsByKey.get(key);
                if (existing != null) {
                    boolean changed = false;
                    if (isBlank(existing.getDoi()) && hasText(doi)) {
                        existing.setDoi(doi);
                        changed = true;
                    }
                    if (isBlank(existing.getExternalUrl()) && hasText(externalUrl)) {
                        existing.setExternalUrl(externalUrl);
                        changed = true;
                    }
                    if (isBlank(existing.getSectionOutlineJson()) && hasText(outlineJson)) {
                        existing.setSectionOutlineJson(outlineJson);
                        changed = true;
                    }
                    if (changed) {
                        updatedMaterials.add(existing);
                    }
                    continue;
                }

                String summary = hasText(seed.summary()) ? seed.summary().trim() : seed.title().trim();
                String privateDigest = hasText(seed.privateSectionDigest())
                        ? seed.privateSectionDigest().trim()
                        : summary;

                FacultyMaterial fm = new FacultyMaterial();
                fm.setFaculty(faculty);
                fm.setTitle(truncate(seed.title().trim(), 300));
                fm.setMaterialType(parseMaterialType(seed.materialType()));
                fm.setPublicationYear(seed.publicationYear());
                fm.setVenue(truncate(trimOrNull(seed.venue()), 255));
                fm.setDoi(doi);
                fm.setExternalUrl(externalUrl);
                fm.setRequiredForContact(seed.requiredForContact());
                fm.setEstimatedReadMinutes(seed.estimatedReadMinutes() != null && seed.estimatedReadMinutes() > 0
                        ? seed.estimatedReadMinutes() : 7);
                fm.setSummary(summary);
                fm.setKeyTakeaways(trimOrNull(seed.keyTakeaways()));
                fm.setSectionOutlineJson(outlineJson);
                fm.setContentText(privateDigest);

                int displayOrder = nextMaterialOrderByEmail.getOrDefault(emailKey, 0);
                fm.setDisplayOrder(displayOrder);
                nextMaterialOrderByEmail.put(emailKey, displayOrder + 1);

                newMaterials.add(fm);
                materialsByKey.put(key, fm);
            }
        }

        if (!newMaterials.isEmpty()) {
            facultyMaterialRepository.saveAll(newMaterials);
        }
        if (!updatedMaterials.isEmpty()) {
            facultyMaterialRepository.saveAll(updatedMaterials);
        }

        // 8. Stage 7: Academic Venues
        List<AcademicVenue> newVenues = new ArrayList<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.VenueSeed seed : safeList(pack.academicVenues())) {
                if (seed == null || isBlank(seed.name())) {
                    continue;
                }
                String nameKey = normalize(seed.name());
                if (venuesByName.containsKey(nameKey)) {
                    continue;
                }

                AcademicVenue v = new AcademicVenue();
                v.setName(truncate(seed.name().trim(), 255));
                String shortName = hasText(seed.acronym()) ? seed.acronym().trim() : seed.name().trim();
                v.setShortName(truncate(shortName, 80));
                v.setVenueType(parseVenueType(seed.venueType()));
                v.setPublisher(truncate(trimOrNull(seed.publisher()), 255));
                v.setField(truncate(trimOrNull(seed.field()), 255));
                v.setSubfields(buildSubfieldsFromKeywords(seed.keywords()));
                v.setAimsAndScope(trimOrNull(seed.scopeSummary()));
                v.setKeywords(trimOrNull(seed.keywords()));
                v.setQuartileOrTier(truncate(trimOrNull(seed.quartileOrRank()), 40));
                v.setImpactMetric(truncate(formatImpactMetric(seed.impactFactor(), seed.quartileOrRank()), 80));
                v.setOpenAccess(Boolean.TRUE.equals(seed.openAccess()));
                v.setApcUsd(parseApcUsd(seed.apcUsd()));
                v.setAvgReviewWeeks(parseReviewWeeks(seed.reviewTurnaround()));
                v.setAcceptanceRatePct(parseFirstDouble(seed.acceptanceRate()));
                v.setNextDeadline(parseDateOrNull(seed.nextDeadline()));
                v.setAbstractDeadline(parseDateOrNull(seed.abstractDeadline()));
                v.setSubmissionUrl(truncate(trimOrNull(seed.websiteUrl()), 1000));
                v.setIssn(truncate(trimOrNull(seed.issn()), 40));
                v.setIndexing(truncate(trimOrNull(seed.indexing()), 255));
                v.setReviewModel(truncate(trimOrNull(seed.reviewModel()), 80));
                v.setPageOrWordLimit(truncate(trimOrNull(seed.pageOrWordLimit()), 120));
                v.setTemplateFormat(truncate(trimOrNull(seed.templateFormat()), 120));
                v.setWaiverSummary(truncate(trimOrNull(seed.waiverSummary()), 300));
                v.setFormattingNotes(buildFormattingNotes(seed));

                newVenues.add(v);
                venuesByName.put(nameKey, v);
            }
        }

        if (!newVenues.isEmpty()) {
            academicVenueRepository.saveAll(newVenues);
        }

        // 9. Stage 8: Funding Campaigns
        List<FundingCampaign> newCampaigns = new ArrayList<>();

        for (AtlasSeedSchema pack : packs) {
            for (AtlasSeedSchema.FundingCampaignSeed seed : safeList(pack.fundingCampaigns())) {
                if (seed == null || isBlank(seed.title())) {
                    continue;
                }
                String titleKey = normalize(seed.title());
                if (campaignsByTitle.containsKey(titleKey)) {
                    continue;
                }
                User researcher = hasText(seed.piEmail()) ? usersByEmail.get(normalize(seed.piEmail())) : null;
                if (researcher == null) {
                    log.debug("GlobalAcademicAtlasSeeder: skipping funding campaign '{}' (PI '{}' not found).",
                            seed.title(), seed.piEmail());
                    continue;
                }

                BigDecimal goal = seed.goalAmountUsd() != null && seed.goalAmountUsd().compareTo(BigDecimal.ZERO) > 0
                        ? seed.goalAmountUsd().setScale(2, RoundingMode.HALF_UP)
                        : new BigDecimal("20000.00");
                BigDecimal raised = seed.raisedAmountUsd() != null && seed.raisedAmountUsd().compareTo(BigDecimal.ZERO) >= 0
                        ? seed.raisedAmountUsd().setScale(2, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

                FundingCampaign fc = new FundingCampaign();
                fc.setTitle(truncate(seed.title().trim(), 255));
                fc.setTagline(truncate(trimOrNull(seed.tagline()), 500));
                fc.setField(truncate(trimOrNull(seed.field()), 255));
                fc.setInstitution(truncate(trimOrNull(seed.institution()), 255));
                fc.setLab(truncate(trimOrNull(seed.lab()), 255));
                fc.setResearcher(researcher);

                ResearchProject linked = firstProjectByPiEmail.get(normalize(researcher.getEmail()));
                if (linked != null) {
                    fc.setLinkedProject(linked);
                    fc.setImageUrl(hasText(linked.getImageUrl()) ? linked.getImageUrl() : DEFAULT_CAMPAIGN_IMAGE);
                } else {
                    fc.setImageUrl(DEFAULT_CAMPAIGN_IMAGE);
                }

                fc.setGoalAmountUsd(goal);
                fc.setRaisedAmountUsd(raised);
                fc.setBackersCount(raised.compareTo(BigDecimal.ZERO) > 0
                        ? Math.max(3, Math.min(48, raised.intValue() / 1200 + 2))
                        : 0);
                fc.setStatus(raised.compareTo(goal) >= 0 ? FundingCampaignStatus.FUNDED : FundingCampaignStatus.ACTIVE);
                LocalDate deadline = parseDateOrNull(seed.deadline());
                fc.setDeadline(deadline != null ? deadline : LocalDate.now().plusDays(90));

                fc.setPublicSummary(trimOrNull(seed.publicSummary()));
                fc.setBudgetBreakdownJson(buildBudgetJson(goal, seed.field()));
                fc.setMilestonesJson(buildMilestonesJson(goal, raised, seed.fundingType()));
                fc.setMethodologyDisclosure(trimOrNull(seed.methodologySummary()));
                fc.setEthicsAndRisksDisclosure(trimOrNull(seed.ethicsStatus()));
                fc.setPreliminaryFindings(trimOrNull(seed.ndaSummary()));
                fc.setNdaRequiredForDeepDetails(seed.hasNdaDossier());
                if (!seed.hasNdaDossier()) {
                    fc.setDataRepoUrl("https://osf.io/insightnest-" + slugify(seed.title()));
                }
                applyDisclosureScore(fc);

                newCampaigns.add(fc);
                campaignsByTitle.put(titleKey, fc);
            }
        }

        if (!newCampaigns.isEmpty()) {
            fundingCampaignRepository.saveAll(newCampaigns);
        }

        return new SeedSummary(
                packs.size(),
                newUniversities.size(),
                updatedUniversities.size(),
                newPrograms.size(),
                updatedPrograms.size(),
                newScholarships.size(),
                updatedScholarships.size(),
                newFacultyUsers.size(),
                newFacultyProfiles.size(),
                newUserProfiles.size(),
                newProjects.size(),
                newMaterials.size(),
                updatedMaterials.size(),
                newVenues.size(),
                newCampaigns.size()
        );
    }

    // -------------------------------------------------------------------------
    // Helper & Formatting Utilities
    // -------------------------------------------------------------------------

    private void applyDisclosureScore(FundingCampaign c) {
        int score = 0;
        if (hasText(c.getPublicSummary())) score += 25;
        if (hasText(c.getBudgetBreakdownJson())) score += 15;
        if (hasText(c.getMilestonesJson())) score += 10;
        if (hasText(c.getMethodologyDisclosure())) score += 15;
        if (hasText(c.getEthicsAndRisksDisclosure())) score += 10;
        if (hasText(c.getPreliminaryFindings())) score += 15;
        if (hasText(c.getDataRepoUrl())) score += 10;

        DisclosureTier tier = DisclosureTier.fromScore(score);
        if (c.isNdaRequiredForDeepDetails() && tier == DisclosureTier.OPEN_SCIENCE) {
            tier = DisclosureTier.VERIFIED;
        }
        c.setDisclosureScore(score);
        c.setDisclosureTier(tier);
    }

    private String buildBudgetJson(BigDecimal goal, String field) {
        int total = Math.max(1000, goal.intValue());
        int equip = (int) Math.round(total * 0.40);
        int compute = (int) Math.round(total * 0.25);
        int stipends = (int) Math.round(total * 0.25);
        int openRelease = Math.max(200, total - equip - compute - stipends);
        String domain = hasText(field) ? field.trim() : "applied scientific research";

        List<Map<String, Object>> items = List.of(
                Map.of("category", "Instrumentation & Field Equipment", "amountUsd", equip,
                        "rationale", "Core experimental hardware, sensors, reagents, and calibration rigs for " + domain + "."),
                Map.of("category", "Validation Assays & Compute", "amountUsd", compute,
                        "rationale", "Independent third-party benchmarks, lab assays, and reproducible compute pipelines."),
                Map.of("category", "Graduate Research Fellowships", "amountUsd", stipends,
                        "rationale", "Direct stipends for MSc/PhD researchers executing data collection and protocol QA."),
                Map.of("category", "Open Dataset & Reproducibility Release", "amountUsd", openRelease,
                        "rationale", "Archival DOI packaging, metadata documentation, and open community dissemination.")
        );
        return toJsonSafe(items);
    }

    private String buildMilestonesJson(BigDecimal goal, BigDecimal raised, String fundingType) {
        int total = Math.max(1000, goal.intValue());
        int m1 = (int) Math.round(total * 0.30);
        int m2 = (int) Math.round(total * 0.70);
        int raisedInt = raised.intValue();
        String track = hasText(fundingType) ? fundingType.replace('_', ' ').toLowerCase(Locale.ROOT) : "milestone tranche";

        List<Map<String, Object>> items = List.of(
                Map.of("phase", "Phase 1", "title", "Protocol Calibration & Baseline Verification",
                        "targetAmountUsd", m1,
                        "deliverable", "Pre-registered baseline metrics, bench calibration report, and QA scripts (" + track + ").",
                        "completed", raisedInt >= m1),
                Map.of("phase", "Phase 2", "title", "Field / Multi-Site Experimental Execution",
                        "targetAmountUsd", m2,
                        "deliverable", "Full multi-site validation dataset with subgroup error audit and open checkpoints.",
                        "completed", raisedInt >= m2),
                Map.of("phase", "Phase 3", "title", "Peer-Reviewed Manuscript & Open Archive Release",
                        "targetAmountUsd", total,
                        "deliverable", "DOI-indexed dataset, open replication repository, and stakeholder impact report.",
                        "completed", raisedInt >= total)
        );
        return toJsonSafe(items);
    }

    private String serializeStringList(List<String> list) {
        if (list == null || list.isEmpty()) {
            return null;
        }
        List<String> cleaned = list.stream()
                .filter(GlobalAcademicAtlasSeeder::hasText)
                .map(String::trim)
                .toList();
        if (cleaned.isEmpty()) {
            return null;
        }
        return toJsonSafe(cleaned);
    }

    private String toJsonSafe(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException ex) {
            log.warn("GlobalAcademicAtlasSeeder: failed JSON serialization: {}", ex.getMessage());
            return null;
        }
    }

    private static String joinDepartments(List<String> topDepartments) {
        if (topDepartments == null || topDepartments.isEmpty()) {
            return null;
        }
        List<String> cleaned = topDepartments.stream()
                .filter(GlobalAcademicAtlasSeeder::hasText)
                .map(s -> s.trim().replace("|", "/"))
                .toList();
        return cleaned.isEmpty() ? null : String.join("|", cleaned);
    }

    private static String joinTags(List<String> tags) {
        if (tags == null || tags.isEmpty()) {
            return null;
        }
        List<String> cleaned = tags.stream()
                .filter(GlobalAcademicAtlasSeeder::hasText)
                .map(String::trim)
                .toList();
        return cleaned.isEmpty() ? null : String.join(", ", cleaned);
    }

    private static String resolveMaterialExternalUrl(String externalUrl, String doi) {
        if (hasText(externalUrl)) {
            return truncate(externalUrl.trim(), 1000);
        }
        if (hasText(doi)) {
            String cleanDoi = doi.trim();
            if (cleanDoi.startsWith("http://") || cleanDoi.startsWith("https://")) {
                return truncate(cleanDoi, 1000);
            }
            return truncate("https://doi.org/" + cleanDoi, 1000);
        }
        return null;
    }

    private static FacultyMaterialType parseMaterialType(String raw) {
        if (isBlank(raw)) {
            return FacultyMaterialType.PAPER;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_');
        try {
            return FacultyMaterialType.valueOf(upper);
        } catch (IllegalArgumentException ex) {
            if (upper.contains("PREPRINT") || upper.contains("ARXIV")) {
                return FacultyMaterialType.PREPRINT;
            }
            if (upper.contains("GUIDE") || upper.contains("MANUAL") || upper.contains("HANDBOOK")) {
                return FacultyMaterialType.LAB_GUIDE;
            }
            if (upper.contains("SYLLABUS")) {
                return FacultyMaterialType.SYLLABUS;
            }
            if (upper.contains("READING")) {
                return FacultyMaterialType.READING_LIST;
            }
            return FacultyMaterialType.PAPER;
        }
    }

    private static VenueType parseVenueType(String raw) {
        if (isBlank(raw)) {
            return VenueType.JOURNAL;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        if (upper.contains("CONF") || upper.contains("SYMP") || upper.contains("WORKSHOP")) {
            return VenueType.CONFERENCE;
        }
        return VenueType.JOURNAL;
    }

    private static String formatImpactMetric(Double impactFactor, String quartileOrRank) {
        if (impactFactor != null && impactFactor > 0) {
            return String.format(Locale.ROOT, "IF %.1f", impactFactor);
        }
        if (hasText(quartileOrRank)) {
            return quartileOrRank.trim();
        }
        return "Peer-Reviewed";
    }

    private static Integer parseApcUsd(String raw) {
        if (isBlank(raw)) {
            return 0;
        }
        String cleaned = raw.replace(",", "").trim();
        String lower = cleaned.toLowerCase(Locale.ROOT);
        if (lower.startsWith("free") || lower.equals("none") || lower.equals("n/a")) {
            return 0;
        }
        Matcher m = NUMBER_PATTERN.matcher(cleaned);
        if (m.find()) {
            try {
                return (int) Math.round(Double.parseDouble(m.group(1)));
            } catch (NumberFormatException ignored) {
                return 0;
            }
        }
        return 0;
    }

    private static Integer parseReviewWeeks(String raw) {
        if (isBlank(raw)) {
            return null;
        }
        String cleaned = raw.trim().toLowerCase(Locale.ROOT);
        Matcher m = NUMBER_PATTERN.matcher(cleaned);
        List<Double> nums = new ArrayList<>();
        while (m.find() && nums.size() < 2) {
            try {
                nums.add(Double.parseDouble(m.group(1)));
            } catch (NumberFormatException ignored) {
                // skip
            }
        }
        if (nums.isEmpty()) {
            return null;
        }
        double val = nums.size() == 2 ? (nums.get(0) + nums.get(1)) / 2.0 : nums.get(0);
        if (cleaned.contains("month")) {
            val *= 4.0;
        } else if (cleaned.contains("day")) {
            val = Math.max(1.0, val / 7.0);
        }
        return (int) Math.round(val);
    }

    private static Double parseFirstDouble(String raw) {
        if (isBlank(raw)) {
            return null;
        }
        Matcher m = NUMBER_PATTERN.matcher(raw.replace(",", ""));
        if (m.find()) {
            try {
                return Double.parseDouble(m.group(1));
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private static String buildSubfieldsFromKeywords(String keywords) {
        if (isBlank(keywords)) {
            return null;
        }
        String[] parts = keywords.split(",");
        List<String> top = new ArrayList<>();
        for (String part : parts) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                top.add(capitalizeWords(trimmed));
                if (top.size() == 5) {
                    break;
                }
            }
        }
        return top.isEmpty() ? null : String.join(", ", top);
    }

    private static String buildFormattingNotes(AtlasSeedSchema.VenueSeed seed) {
        List<String> parts = new ArrayList<>();
        if (hasText(seed.pageOrWordLimit())) {
            parts.add("Limit: " + seed.pageOrWordLimit().trim());
        }
        if (hasText(seed.templateFormat())) {
            parts.add("Template: " + seed.templateFormat().trim());
        }
        if (hasText(seed.reviewModel())) {
            parts.add("Review: " + seed.reviewModel().trim());
        }
        if (hasText(seed.waiverSummary())) {
            parts.add(seed.waiverSummary().trim());
        }
        return parts.isEmpty() ? null : String.join("; ", parts) + ".";
    }

    private static String normalizeCurrency(String raw) {
        if (isBlank(raw)) {
            return "USD";
        }
        Matcher m = CURRENCY_CODE_PATTERN.matcher(raw.trim().toUpperCase(Locale.ROOT));
        if (m.find()) {
            return m.group(1);
        }
        return "USD";
    }

    private static LocalDate parseDateOrNull(String raw) {
        if (isBlank(raw)) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.length() < 10) {
            return null;
        }
        try {
            return LocalDate.parse(trimmed.substring(0, 10));
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    private static String slugify(String text) {
        if (isBlank(text)) {
            return "research-campaign";
        }
        String slug = text.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return slug.length() > 48 ? slug.substring(0, 48).replaceAll("-+$", "") : slug;
    }

    private static String capitalizeWords(String input) {
        String[] words = input.split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < words.length; i++) {
            String w = words[i];
            if (w.isEmpty()) continue;
            if (sb.length() > 0) sb.append(' ');
            if (w.length() <= 3 && w.equals(w.toUpperCase(Locale.ROOT))) {
                sb.append(w);
            } else {
                sb.append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
            }
        }
        return sb.toString();
    }

    private static String compositeKey(String left, String right) {
        return normalize(left) + "|" + normalize(right);
    }

    private static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }

    private static String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String truncate(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static <T> List<T> safeList(List<T> list) {
        return list == null ? List.of() : list;
    }
}

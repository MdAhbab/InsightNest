package com.insightnest.seed;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.funding.DisclosureTier;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class GlobalAcademicAtlasSeederTest {

    @Mock private UniversityRepository universityRepository;
    @Mock private ProgramRepository programRepository;
    @Mock private ScholarshipRepository scholarshipRepository;
    @Mock private UserRepository userRepository;
    @Mock private FacultyProfileRepository facultyProfileRepository;
    @Mock private UserProfileRepository userProfileRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private FacultyMaterialRepository facultyMaterialRepository;
    @Mock private AcademicVenueRepository academicVenueRepository;
    @Mock private FundingCampaignRepository fundingCampaignRepository;
    @Mock private PasswordEncoder passwordEncoder;

    private ObjectMapper objectMapper;
    private GlobalAcademicAtlasSeeder seeder;

    private List<University> uniStore;
    private List<Program> progStore;
    private List<Scholarship> schStore;
    private List<User> userStore;
    private List<FacultyProfile> facultyProfileStore;
    private List<UserProfile> userProfileStore;
    private List<ResearchProject> projectStore;
    private List<FacultyMaterial> materialStore;
    private List<AcademicVenue> venueStore;
    private List<FundingCampaign> campaignStore;

    private final AtomicLong idSeq = new AtomicLong(1);

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        seeder = new GlobalAcademicAtlasSeeder(
                universityRepository,
                programRepository,
                scholarshipRepository,
                userRepository,
                facultyProfileRepository,
                userProfileRepository,
                researchProjectRepository,
                facultyMaterialRepository,
                academicVenueRepository,
                fundingCampaignRepository,
                passwordEncoder,
                objectMapper
        );

        uniStore = new ArrayList<>();
        progStore = new ArrayList<>();
        schStore = new ArrayList<>();
        userStore = new ArrayList<>();
        facultyProfileStore = new ArrayList<>();
        userProfileStore = new ArrayList<>();
        projectStore = new ArrayList<>();
        materialStore = new ArrayList<>();
        venueStore = new ArrayList<>();
        campaignStore = new ArrayList<>();

        wireStatefulRepository(universityRepository, uniStore);
        wireStatefulRepository(programRepository, progStore);
        wireStatefulRepository(scholarshipRepository, schStore);
        wireStatefulRepository(userRepository, userStore);
        wireStatefulRepository(facultyProfileRepository, facultyProfileStore);
        wireStatefulRepository(userProfileRepository, userProfileStore);
        wireStatefulRepository(researchProjectRepository, projectStore);
        wireStatefulRepository(facultyMaterialRepository, materialStore);
        wireStatefulRepository(academicVenueRepository, venueStore);
        wireStatefulRepository(fundingCampaignRepository, campaignStore);

        lenient().when(passwordEncoder.encode(anyString())).thenAnswer(inv -> "$2a$10$mockedHashForAtlasFaculty");
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private <T> void wireStatefulRepository(org.springframework.data.jpa.repository.JpaRepository<T, Long> repo, List<T> store) {
        lenient().when(repo.findAll()).thenAnswer(inv -> new ArrayList<>(store));
        lenient().when(repo.saveAll(anyIterable())).thenAnswer(inv -> {
            Iterable<T> incoming = (Iterable<T>) inv.getArgument(0);
            List<T> saved = new ArrayList<>();
            for (T entity : incoming) {
                Object existingId = ReflectionTestUtils.getField(entity, "id");
                if (existingId == null) {
                    ReflectionTestUtils.setField(entity, "id", idSeq.getAndIncrement());
                    store.add(entity);
                } else if (!store.contains(entity)) {
                    store.add(entity);
                }
                saved.add(entity);
            }
            return saved;
        });
    }

    @Test
    void asiaOceaniaBdJson_parsesCleanlyAndSatisfiesAllAcademicAtlasInvariants() throws Exception {
        ClassPathResource resource = new ClassPathResource("seed/atlas_asia_oceania_bd.json");
        assertTrue(resource.exists(), "seed/atlas_asia_oceania_bd.json must exist on classpath");

        String rawJson = new String(resource.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        assertFalse(rawJson.contains("\u2014"), "Atlas JSON must contain ZERO em-dashes");
        assertFalse(rawJson.contains("\u2013"), "Atlas JSON must contain ZERO en-dashes");

        AtlasSeedSchema schema = objectMapper.readValue(rawJson, AtlasSeedSchema.class);
        assertNotNull(schema);

        // 1. Universities: 64+ total, 20 Bangladesh + China, Japan, Singapore, Malaysia, Australia, New Zealand
        assertNotNull(schema.universities());
        assertTrue(schema.universities().size() >= 64, "Expected >= 64 universities, got " + schema.universities().size());

        Map<String, Integer> byCountry = new HashMap<>();
        Set<String> uniNames = new HashSet<>();
        for (AtlasSeedSchema.UniversitySeed u : schema.universities()) {
            assertNotNull(u.name());
            assertTrue(uniNames.add(u.name().toLowerCase(Locale.ROOT)), "Duplicate university: " + u.name());
            byCountry.merge(u.country(), 1, Integer::sum);

            assertNotNull(u.topDepartments(), "Missing topDepartments on " + u.name());
            assertEquals(20, u.topDepartments().size(), "Expected exactly 20 departments for " + u.name());
            Set<String> uniqueDepts = new HashSet<>();
            for (String dept : u.topDepartments()) {
                assertNotNull(dept);
                assertFalse(dept.isBlank(), "Blank department in " + u.name());
                assertFalse(dept.contains("|"), "Department must not contain pipe delimiter in " + u.name());
                assertTrue(uniqueDepts.add(dept.toLowerCase(Locale.ROOT)), "Duplicate department in " + u.name() + ": " + dept);
            }
            assertNotNull(u.ranking());
            assertNotNull(u.foundedYear());
            assertNotNull(u.studentCount());
            assertTrue(u.website() != null && u.website().startsWith("https://"));
            assertTrue(u.imageUrl() != null && u.imageUrl().startsWith("https://images.unsplash.com/"));
            assertTrue(u.description() != null && !u.description().isBlank());
            assertTrue(u.tags() != null && !u.tags().isEmpty());
        }

        assertTrue(byCountry.getOrDefault("Bangladesh", 0) >= 20, "Must include all top 20 Bangladeshi universities");
        assertTrue(byCountry.getOrDefault("China", 0) >= 10, "Must include 10 Chinese universities");
        assertTrue(byCountry.getOrDefault("Japan", 0) >= 10, "Must include 10 Japanese universities");
        assertTrue(byCountry.getOrDefault("Singapore", 0) >= 4, "Must include 4 Singaporean universities");
        assertTrue(byCountry.getOrDefault("Malaysia", 0) >= 8, "Must include 8 Malaysian universities");
        assertTrue(byCountry.getOrDefault("Australia", 0) >= 8, "Must include 8 Australian universities");
        assertTrue(byCountry.getOrDefault("New Zealand", 0) >= 6, "Must include 6 New Zealand universities");

        // 2. Programs: 130+, valid university refs, future deadlines, detailed applicationProcedure
        assertNotNull(schema.programs());
        assertTrue(schema.programs().size() >= 130, "Expected >= 130 programs, got " + schema.programs().size());
        LocalDate minDeadline = LocalDate.of(2026, 12, 20);
        LocalDate maxDeadline = LocalDate.of(2027, 7, 31);
        for (AtlasSeedSchema.ProgramSeed p : schema.programs()) {
            assertTrue(uniNames.contains(p.universityName().toLowerCase(Locale.ROOT)),
                    "Program references unknown university: " + p.universityName());
            assertNotNull(p.applicationProcedure());
            assertTrue(p.applicationProcedure().length() >= 80, "Application procedure too short on " + p.name());
            assertTrue(p.officialUrl() != null && !p.officialUrl().isBlank(), "Missing officialUrl on " + p.name());
            LocalDate dl = LocalDate.parse(p.applicationDeadline());
            assertFalse(dl.isBefore(minDeadline) || dl.isAfter(maxDeadline),
                    "Program deadline out of window for " + p.name() + ": " + dl);
        }

        // 3. Scholarships: 50+, exact 3-letter ISO currency, future deadline, step-by-step applicationProcedure
        assertNotNull(schema.scholarships());
        assertTrue(schema.scholarships().size() >= 50, "Expected >= 50 scholarships, got " + schema.scholarships().size());
        Set<String> validCurrencies = Set.of("BDT", "CNY", "JPY", "SGD", "MYR", "AUD", "NZD", "USD");
        for (AtlasSeedSchema.ScholarshipSeed s : schema.scholarships()) {
            assertNotNull(s.amount());
            assertTrue(s.amount().signum() > 0);
            assertNotNull(s.currency());
            assertEquals(3, s.currency().length());
            assertTrue(validCurrencies.contains(s.currency()), "Unexpected currency: " + s.currency());
            assertTrue(LocalDate.parse(s.deadline()).isAfter(LocalDate.of(2026, 12, 19)));
            assertTrue(s.applicationProcedure() != null && s.applicationProcedure().length() >= 80,
                    "Missing detailed applicationProcedure on scholarship " + s.title());
            assertTrue(s.eligibility() != null && !s.eligibility().isBlank());
            assertTrue(s.officialUrl() != null && !s.officialUrl().isBlank());
        }

        // 4. Faculty (26+), ResearchProjects (38+), Copyright-Safe Materials (48+), Venues (20+), FundingCampaigns (8+)
        assertTrue(schema.faculty().size() >= 26, "Expected >= 26 faculty");
        Set<String> facultyEmails = new HashSet<>();
        for (AtlasSeedSchema.FacultySeed f : schema.faculty()) {
            assertTrue(facultyEmails.add(f.email().toLowerCase(Locale.ROOT)), "Duplicate faculty email: " + f.email());
            assertTrue(uniNames.contains(f.institution().toLowerCase(Locale.ROOT)),
                    "Faculty institution missing from universities: " + f.institution());
        }

        assertTrue(schema.researchProjects().size() >= 38, "Expected >= 38 research projects");
        for (AtlasSeedSchema.ResearchProjectSeed rp : schema.researchProjects()) {
            assertTrue(facultyEmails.contains(rp.piEmail().toLowerCase(Locale.ROOT)),
                    "Project references unknown piEmail: " + rp.piEmail());
        }

        assertTrue(schema.facultyMaterials().size() >= 48, "Expected >= 48 faculty materials");
        for (AtlasSeedSchema.FacultyMaterialSeed m : schema.facultyMaterials()) {
            assertTrue(facultyEmails.contains(m.facultyEmail().toLowerCase(Locale.ROOT)),
                    "Material references unknown facultyEmail: " + m.facultyEmail());
            assertTrue(m.doi() != null && m.doi().startsWith("10."), "Invalid DOI on " + m.title());
            assertTrue(m.externalUrl() != null && m.externalUrl().startsWith("https://doi.org/"),
                    "externalUrl must resolve via https://doi.org/ on " + m.title());
            assertNotNull(m.sectionOutline());
            assertTrue(m.sectionOutline().size() >= 5 && m.sectionOutline().size() <= 6,
                    "sectionOutline must contain 5-6 headings on " + m.title());
            assertTrue(m.summary() != null && !m.summary().isBlank());
            assertTrue(m.privateSectionDigest() != null && m.privateSectionDigest().split("\\s+").length >= 90,
                    "privateSectionDigest must be substantive for AI review cross-check on " + m.title());
        }

        assertTrue(schema.academicVenues().size() >= 20, "Expected >= 20 academic venues");
        assertTrue(schema.fundingCampaigns().size() >= 8, "Expected >= 8 funding campaigns");
    }

    @Test
    void seeder_skipsAbsentResourceCleanlyWithoutThrowing() {
        GlobalAcademicAtlasSeeder.SeedSummary emptySummary = assertDoesNotThrow(
                () -> seeder.seedFromResources(List.of("seed/non_existent_pack.json"))
        );
        assertEquals(0, emptySummary.packsLoaded());
        assertEquals(0, emptySummary.totalInserted());
    }

    @Test
    void seeder_seedsBatchFastHashesPasswordOnceAndIsIdempotentOnReRun() throws Exception {
        long startNs = System.nanoTime();
        GlobalAcademicAtlasSeeder.SeedSummary first = seeder.seedFromResources(
                GlobalAcademicAtlasSeeder.DEFAULT_ATLAS_RESOURCES
        );
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;

        assertTrue(first.packsLoaded() >= 1);
        assertTrue(first.universitiesInserted() >= 64);
        assertTrue(first.programsInserted() >= 130);
        assertTrue(first.scholarshipsInserted() >= 50);
        assertTrue(first.facultyUsersInserted() >= 26);
        assertEquals(first.facultyUsersInserted(), first.facultyProfilesInserted());
        assertEquals(first.facultyUsersInserted(), first.userProfilesInserted());
        assertTrue(first.researchProjectsInserted() >= 38);
        assertTrue(first.facultyMaterialsInserted() >= 48);
        assertTrue(first.academicVenuesInserted() >= 20);
        assertTrue(first.fundingCampaignsInserted() >= 8);
        assertTrue(elapsedMs < 3000, "Batch seeding should finish in < 3s, took " + elapsedMs + " ms");

        // BCrypt password encoding must run ONLY ONCE across all 28+ faculty users!
        verify(passwordEncoder, times(1)).encode(anyString());

        // Verify University pipe-joined 20 departments
        University buet = uniStore.stream()
                .filter(u -> "Bangladesh University of Engineering and Technology".equalsIgnoreCase(u.getName()))
                .findFirst()
                .orElseThrow();
        assertNotNull(buet.getDepartments());
        assertEquals(20, buet.getDepartments().split("\\|").length);

        // Verify Faculty user role + profiles
        for (User u : userStore) {
            assertTrue(u.getRoles().contains(Role.FACULTY));
            assertEquals("$2a$10$mockedHashForAtlasFaculty", u.getPassword());
        }

        // Verify FacultyMaterial copyright-safe fields + serialized sectionOutlineJson + private digest in contentText
        FacultyMaterial sampleMat = materialStore.get(0);
        assertNotNull(sampleMat.getDoi());
        assertTrue(sampleMat.getExternalUrl().startsWith("https://doi.org/"));
        assertNotNull(sampleMat.getContentText());
        assertFalse(sampleMat.getContentText().equals(sampleMat.getSummary()),
                "contentText must store privateSectionDigest rather than repeating only the public summary");
        List<String> parsedOutline = objectMapper.readValue(
                sampleMat.getSectionOutlineJson(), new TypeReference<>() {}
        );
        assertTrue(parsedOutline.size() >= 5);

        // Verify FundingCampaign disclosure scoring & NDA tier capping
        assertTrue(campaignStore.stream().anyMatch(c ->
                !c.isNdaRequiredForDeepDetails() && c.getDisclosureTier() == DisclosureTier.OPEN_SCIENCE));
        assertTrue(campaignStore.stream().anyMatch(c ->
                c.isNdaRequiredForDeepDetails() && c.getDisclosureTier() == DisclosureTier.VERIFIED));

        // Second run must be 100% idempotent (zero inserts, zero backfills, zero extra BCrypt calls!)
        int uniCountAfterFirst = uniStore.size();
        int progCountAfterFirst = progStore.size();
        int schCountAfterFirst = schStore.size();
        int userCountAfterFirst = userStore.size();
        int matCountAfterFirst = materialStore.size();
        int venueCountAfterFirst = venueStore.size();
        int campCountAfterFirst = campaignStore.size();

        GlobalAcademicAtlasSeeder.SeedSummary second = seeder.seedFromResources(
                GlobalAcademicAtlasSeeder.DEFAULT_ATLAS_RESOURCES
        );

        assertEquals(0, second.totalInserted(), "Second seeder run must insert 0 rows");
        assertEquals(0, second.universitiesBackfilled());
        assertEquals(0, second.programsBackfilled());
        assertEquals(0, second.scholarshipsBackfilled());
        assertEquals(0, second.facultyMaterialsBackfilled());
        assertEquals(uniCountAfterFirst, uniStore.size());
        assertEquals(progCountAfterFirst, progStore.size());
        assertEquals(schCountAfterFirst, schStore.size());
        assertEquals(userCountAfterFirst, userStore.size());
        assertEquals(matCountAfterFirst, materialStore.size());
        assertEquals(venueCountAfterFirst, venueStore.size());
        assertEquals(campCountAfterFirst, campaignStore.size());
        verify(passwordEncoder, times(1)).encode(anyString());
    }

    @Test
    void seeder_backfillsMissingDepartmentsProceduresUrlsAndDoiOnExistingRecords() {
        University existingBuet = new University();
        ReflectionTestUtils.setField(existingBuet, "id", idSeq.getAndIncrement());
        existingBuet.setName("Bangladesh University of Engineering and Technology");
        existingBuet.setCountry("Bangladesh");
        existingBuet.setCity("Dhaka");
        existingBuet.setDepartments(null); // missing!
        uniStore.add(existingBuet);

        Program existingBuetMsc = new Program();
        ReflectionTestUtils.setField(existingBuetMsc, "id", idSeq.getAndIncrement());
        existingBuetMsc.setUniversity(existingBuet);
        existingBuetMsc.setName("MSc in Computer Science and Engineering");
        existingBuetMsc.setApplicationProcedure(""); // blank!
        existingBuetMsc.setOfficialUrl(null); // missing!
        progStore.add(existingBuetMsc);

        Scholarship existingMext = new Scholarship();
        ReflectionTestUtils.setField(existingMext, "id", idSeq.getAndIncrement());
        existingMext.setTitle("MEXT Research Student Scholarship (Japan)");
        existingMext.setApplicationProcedure(null); // missing!
        existingMext.setOfficialUrl("   "); // blank!
        schStore.add(existingMext);

        User existingProf = new User();
        ReflectionTestUtils.setField(existingProf, "id", idSeq.getAndIncrement());
        existingProf.setFullName("Prof. Dr. Mahmudul Hasan");
        existingProf.setEmail("mahmudul.hasan@cse.buet.ac.bd");
        existingProf.setPassword("$2a$10$existingHash");
        existingProf.setRoles(new HashSet<>(Set.of(Role.FACULTY)));
        userStore.add(existingProf);

        FacultyMaterial existingPaper = new FacultyMaterial();
        ReflectionTestUtils.setField(existingPaper, "id", idSeq.getAndIncrement());
        existingPaper.setFaculty(existingProf);
        existingPaper.setTitle("BanglaCite: Faithful Cross-Lingual Scientific Claim Verification Across South Asian Corpora");
        existingPaper.setSummary("Existing abstract.");
        existingPaper.setContentText("Existing private digest.");
        existingPaper.setDoi(null);
        existingPaper.setSectionOutlineJson(null);
        materialStore.add(existingPaper);

        GlobalAcademicAtlasSeeder.SeedSummary summary = seeder.seedFromResources(
                List.of("seed/atlas_asia_oceania_bd.json")
        );

        assertEquals(1, summary.universitiesBackfilled());
        assertEquals(1, summary.programsBackfilled());
        assertEquals(1, summary.scholarshipsBackfilled());
        assertEquals(1, summary.facultyMaterialsBackfilled());

        assertNotNull(existingBuet.getDepartments());
        assertEquals(20, existingBuet.getDepartments().split("\\|").length);

        assertNotNull(existingBuetMsc.getApplicationProcedure());
        assertTrue(existingBuetMsc.getApplicationProcedure().contains("1."));
        assertNotNull(existingBuetMsc.getOfficialUrl());

        assertNotNull(existingMext.getApplicationProcedure());
        assertTrue(existingMext.getApplicationProcedure().contains("1."));
        assertNotNull(existingMext.getOfficialUrl());
        assertTrue(existingMext.getOfficialUrl().startsWith("https://"));

        assertNotNull(existingPaper.getDoi());
        assertTrue(existingPaper.getDoi().startsWith("10."));
        assertNotNull(existingPaper.getSectionOutlineJson());
        assertTrue(existingPaper.getExternalUrl().startsWith("https://doi.org/"));

        // Verify zero duplicates created for those pre-existing items
        assertEquals(1, uniStore.stream()
                .filter(u -> "Bangladesh University of Engineering and Technology".equalsIgnoreCase(u.getName()))
                .count());
        assertEquals(1, progStore.stream()
                .filter(p -> p.getUniversity() != null
                        && "Bangladesh University of Engineering and Technology".equalsIgnoreCase(p.getUniversity().getName())
                        && "MSc in Computer Science and Engineering".equalsIgnoreCase(p.getName()))
                .count());
        assertEquals(1, schStore.stream()
                .filter(s -> "MEXT Research Student Scholarship (Japan)".equalsIgnoreCase(s.getTitle()))
                .count());
    }
}

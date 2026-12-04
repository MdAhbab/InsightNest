package com.insightnest.subscription;

import com.insightnest.auth.AuthService;
import com.insightnest.auth.dto.ShowcasePersonaDto;
import com.insightnest.faculty.FacultyInterviewSession;
import com.insightnest.faculty.FacultyInterviewSessionRepository;
import com.insightnest.faculty.FacultyInterviewTurn;
import com.insightnest.faculty.FacultyInterviewTurnRepository;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialOutlineUtil;
import com.insightnest.faculty.FacultyMaterialRead;
import com.insightnest.faculty.FacultyMaterialReadRepository;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.faculty.FacultyMaterialType;
import com.insightnest.faculty.InterviewSessionStatus;
import com.insightnest.faculty.InterviewSpeaker;
import com.insightnest.messaging.Conversation;
import com.insightnest.messaging.ConversationMessage;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.research.ResearchJoinRequest;
import com.insightnest.research.ResearchJoinRequestRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

/**
 * Idempotently provisions all 10 passwordless showcase stakeholder personas,
 * backfills copyright-compliant DOIs & section outlines on FacultyMaterial rows,
 * activates Arif Hossain's Researcher Pro PPP subscription, and seeds
 * Prof. Dr. Farhan Rahman's Priority #1 vs Regular #2 inbox + Prof. Dr. Lukas Meier's
 * cross-faculty privacy verification inbox.
 */
@Component
@Order(45)
public class PersonaAndPriorityDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(PersonaAndPriorityDataSeeder.class);

    private final UserRepository userRepository;
    private final UniversityRepository universityRepository;
    private final UserProfileRepository userProfileRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final UserSubscriptionRepository subscriptionRepository;
    private final FacultyMaterialRepository materialRepository;
    private final FacultyMaterialReadRepository materialReadRepository;
    private final FacultyInterviewSessionRepository interviewSessionRepository;
    private final FacultyInterviewTurnRepository interviewTurnRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final ResearchJoinRequestRepository joinRequestRepository;
    private final ConversationRepository conversationRepository;
    private final ConversationMessageRepository messageRepository;
    private final PasswordEncoder passwordEncoder;
    private final String defaultShowcasePassword;

    public PersonaAndPriorityDataSeeder(UserRepository userRepository,
                                        UniversityRepository universityRepository,
                                        UserProfileRepository userProfileRepository,
                                        LearnerProfileRepository learnerProfileRepository,
                                        FacultyProfileRepository facultyProfileRepository,
                                        UserSubscriptionRepository subscriptionRepository,
                                        FacultyMaterialRepository materialRepository,
                                        FacultyMaterialReadRepository materialReadRepository,
                                        FacultyInterviewSessionRepository interviewSessionRepository,
                                        FacultyInterviewTurnRepository interviewTurnRepository,
                                        ResearchProjectRepository researchProjectRepository,
                                        ResearchJoinRequestRepository joinRequestRepository,
                                        ConversationRepository conversationRepository,
                                        ConversationMessageRepository messageRepository,
                                        PasswordEncoder passwordEncoder,
                                        @Value("${app.demo.showcase-password:Admin@123}") String defaultShowcasePassword) {
        this.userRepository = userRepository;
        this.universityRepository = universityRepository;
        this.userProfileRepository = userProfileRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.materialRepository = materialRepository;
        this.materialReadRepository = materialReadRepository;
        this.interviewSessionRepository = interviewSessionRepository;
        this.interviewTurnRepository = interviewTurnRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.joinRequestRepository = joinRequestRepository;
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.passwordEncoder = passwordEncoder;
        this.defaultShowcasePassword = defaultShowcasePassword;
    }

    @Override
    @Transactional
    public void run(String... args) {
        // 1. Ensure all 10 named stakeholder accounts exist with normalized names & roles
        for (ShowcasePersonaDto persona : AuthService.SHOWCASE_PERSONAS) {
            ensureShowcaseUser(persona);
        }

        User nusrat = userRepository.findByEmail("nusrat.jahan@insightnest.com").orElseThrow();
        User arif = userRepository.findByEmail("arif.hossain@du.ac.bd").orElseThrow();
        User farhan = userRepository.findByEmail("farhan.rahman@insightnest.com").orElseThrow();
        User lukas = userRepository.findByEmail("lukas.meier@ethz.ch").orElseThrow();
        User tanvir = userRepository.findByEmail("rep.demo@insightnest.com").orElseThrow();
        User claire = userRepository.findByEmail("claire.moreau@tum.de").orElseThrow();
        User tariq = userRepository.findByEmail("funder.demo@insightnest.com").orElseThrow();
        User elena = userRepository.findByEmail("elena.rostova@helvetia-science.ch").orElseThrow();
        User kamal = userRepository.findByEmail("admin@insightnest.com").orElseThrow();
        User sarah = userRepository.findByEmail("sarah.jenkins@insightnest.org").orElseThrow();

        // Bind University Representatives to BUET and TUM if present
        bindUniversityIfPresent(tanvir, "Bangladesh University of Engineering and Technology", "BUET");
        bindUniversityIfPresent(claire, "Technical University of Munich", "Technische Universität München", "TUM");

        // 2. Seed rich UserProfile, LearnerProfile, and FacultyProfile records
        seedProfiles(nusrat, arif, farhan, lukas, tanvir, claire, tariq, elena, kamal, sarah);

        // 3. Ensure Arif Hossain has active RESEARCHER_PRO PPP_SCHOLAR subscription
        ensureArifProPppSubscription(arif);
        ensureFreeScholarSubscription(nusrat);

        // 4. Ensure Prof. Farhan Rahman & Prof. Lukas Meier have open projects + required DOI works
        ResearchProject farhanProject = ensureFarhanProjectAndMaterials(farhan);
        ensureLukasProjectAndMaterials(lukas);

        // 5. Backfill realistic DOIs and sectionOutlineJson across any FacultyMaterial missing them (zero em-dashes)
        backfillAllMaterialDoisAndOutlines();

        // 6. Seed Nusrat (Priority #1: Reviews + Viva 89/100) & Arif (Regular #2: Reviews only, NO Viva) for Prof. Farhan,
        //    plus Nusrat -> Prof. Meier (Reviews only, NO Viva) for cross-faculty scoping proof
        seedPriorityAndRegularShowcaseInboxes(nusrat, arif, farhan, lukas, farhanProject);

        log.info("PersonaAndPriorityDataSeeder: verified 10 showcase personas, subscriptions, DOIs, and faculty priority inboxes.");
    }

    private User ensureShowcaseUser(ShowcasePersonaDto persona) {
        String email = persona.email().trim().toLowerCase(Locale.ROOT);
        Role expectedRole = Role.valueOf(persona.role());
        Optional<User> existingOpt = userRepository.findByEmail(email);
        if (existingOpt.isPresent()) {
            User existing = existingOpt.get();
            boolean changed = false;
            if (!persona.fullName().equals(existing.getFullName())) {
                existing.setFullName(persona.fullName());
                changed = true;
            }
            Set<Role> roles = existing.getRoles() != null ? new HashSet<>(existing.getRoles()) : new HashSet<>();
            if (!roles.contains(expectedRole)) {
                roles.add(expectedRole);
                existing.setRoles(roles);
                changed = true;
            }
            if (!existing.isEnabledFlag() || existing.isSuspended()) {
                existing.setEnabled(true);
                existing.setSuspended(false);
                changed = true;
            }
            return changed ? userRepository.save(existing) : existing;
        }

        User created = new User();
        created.setFullName(persona.fullName());
        created.setEmail(email);
        created.setPassword(passwordEncoder.encode(defaultShowcasePassword));
        created.setRoles(new HashSet<>(Set.of(expectedRole)));
        created.setEnabled(true);
        created.setSuspended(false);
        return userRepository.save(created);
    }

    private void bindUniversityIfPresent(User rep, String... candidateNames) {
        if (rep.getRepresentedUniversity() != null || universityRepository == null) {
            return;
        }
        List<University> allUnis = universityRepository.findAll();
        for (String target : candidateNames) {
            String lowerTarget = target.toLowerCase(Locale.ROOT);
            Optional<University> match = allUnis.stream()
                    .filter(u -> u.getName() != null && (
                            u.getName().equalsIgnoreCase(target)
                                    || u.getName().toLowerCase(Locale.ROOT).contains(lowerTarget)))
                    .findFirst();
            if (match.isPresent()) {
                rep.setRepresentedUniversity(match.get());
                userRepository.save(rep);
                return;
            }
        }
    }

    private void seedProfiles(User nusrat, User arif, User farhan, User lukas,
                              User tanvir, User claire, User tariq, User elena,
                              User kamal, User sarah) {
        upsertUserProfile(nusrat, "MSc Computer Science Candidate",
                "Bangladesh University of Engineering and Technology (BUET)",
                "Department of Computer Science and Engineering",
                "0000-0002-4189-3201", false, null, 3, 48,
                "MSc researcher specializing in physics-guided hydrological ML, calibrated uncertainty estimation, and LoRaWAN sensor pipelines.");

        upsertLearnerProfile(nusrat,
                "BSc in Computer Science & Engineering, BUET (First Class Honours); MSc CSE Candidate, BUET",
                "3.91",
                "8.0",
                "Quantile Gradient-Boosted Flood Stage Forecaster in Python & PyTorch; LoRaWAN River Telemetry Anomaly Filter; Spatiotemporal Calibration Benchmark",
                "Jahan, N. et al. (2025). Calibrated Hydrological Residuals for Monsoon Basin Telemetry.",
                "Bangladesh",
                "Prospective PhD scholar working at the intersection of hydrological forecasting, sensor calibration, and reproducible ML.");

        upsertUserProfile(arif, "Doctoral Researcher in Climate & Biomedical Data",
                "University of Dhaka",
                "Department of Data Science & Environmental Informatics",
                "0000-0003-6104-9821", false, null, 5, 86,
                "Doctoral candidate researching multi-site environmental telemetry, satellite heat exposure mapping, and clinical risk calibration.");

        upsertLearnerProfile(arif,
                "MSc in Applied Statistics & Data Science, University of Dhaka; Doctoral Researcher, University of Dhaka",
                "3.84",
                "7.5",
                "Bayesian Sensor Drift Transfer in Python & R; Satellite Urban Heat Downscaling Pipeline",
                "Hossain, A. et al. (2025). Spatiotemporal Exposure Mapping in Deltaic Cities.",
                "Bangladesh",
                "Doctoral researcher utilizing InsightNest Researcher Pro (Regional PPP) for international fellowship and lab collaborations.");

        upsertUserProfile(farhan, "Professor of Climate ML & Hydrological Systems",
                "University of Oxford / BUET Visiting Chair",
                "Department of Civil, Environmental & Hydrological Systems",
                "0000-0001-8422-6159", true,
                "Accepting 2 PhD / MSc scholars for Fall 2027 in hydrological ML, Muskingum-Cunge flood routing, Python/PyTorch, and IoT river telemetry.",
                34, 4120,
                "Principal Investigator of the Climate & Hydrological Intelligence Lab focusing on physics-guided flood forecasting, LoRaWAN ultrasonic sensing, and calibrated uncertainty.");

        upsertFacultyProfile(farhan,
                "Hydrological ML, Physics-Guided Flood Forecasting, LoRaWAN Telemetry, Calibration",
                "Muskingum-Cunge hydrodynamic routing, quantile gradient boosting, forward-chaining monsoon splits, sensor drift calibration, SAR flood assimilation",
                "Department of Civil, Environmental & Hydrological Systems",
                "CE-6401 Physics-Guided Environmental Machine Learning; WR-6204 Basin Telemetry & Uncertainty",
                "Rahman, F. (2025). Physics-Guided Ensemble River-Stage Forecasting with Low-Cost Ultrasonic Telemetry. Water Resources Research, doi:10.1029/2025WR038412.",
                "Leading cross-continental research between Oxford and BUET on flood early-warning systems and open environmental sensing.");

        upsertUserProfile(lukas, "Professor of Autonomous Robotics & Embedded AI",
                "ETH Zürich",
                "Autonomous Systems & Embedded Perception Lab",
                "0000-0002-7310-4498", true,
                "Accepting 2 doctoral fellows in visual-inertial SLAM, C++/ROS2 field robotics, and safety-certified TinyML control.",
                41, 5890,
                "Director of the Autonomous Field Robotics Group at ETH Zürich developing resilient perception and onboard TinyML control for alpine and subterranean robots.");

        upsertFacultyProfile(lukas,
                "Autonomous Field Robotics, Visual-Inertial Navigation, Embedded TinyML, Safe Control",
                "LiDAR-visual-inertial odometry, quantized onboard neural policies, formal control barrier certificates, ROS2 hardware-in-the-loop verification",
                "Department of Mechanical and Process Engineering (D-MAVT), ETH Zürich",
                "151-0854 Autonomous Mobile Robots; 227-0491 Embedded AI for Cyber-Physical Systems",
                "Meier, L. (2025). Certifiably Safe Visual-Inertial Navigation Under Severe Illumination Shift. IEEE Transactions on Robotics, doi:10.1109/TRO.2025.3418920.",
                "Investigating certifiable autonomy and low-power embedded intelligence on legged and aerial field robots.");

        upsertUserProfile(tanvir, "Graduate Admissions Coordinator",
                "Bangladesh University of Engineering and Technology (BUET)",
                "BUET Admissions Desk",
                null, false, null, null, null,
                "Coordinating graduate engineering programme listings, fellowship nominations, and international applicant dossiers at BUET.");

        upsertUserProfile(claire, "International Graduate Admissions Director",
                "Technical University of Munich (TUM)",
                "TUM Center for Study and Teaching - International Admissions",
                "0000-0002-1940-8812", false, null, null, null,
                "Directing English-taught MSc and doctoral admissions tracks, aptitude assessments, and DAAD scholarship nominations at TUM.");

        UserProfile tariqProfile = upsertUserProfile(tariq, "Program Director, Science Grants",
                "Frontier Science Catalyst Foundation",
                "Climate, AI & Translational Science Grants",
                "0000-0003-2714-889X", false, null, null, null,
                "Directing milestone-based open-science micro-grants and verified NDA technical due diligence.");
        tariqProfile.setFunderOrganization("Frontier Science Catalyst Foundation");
        tariqProfile.setFunderFocusAreas("Hydrological telemetry, climate ML, clean water engineering, open hardware, reproducible benchmarks");
        tariqProfile.setFunderTicketRange("$2,500 - $35,000");
        userProfileRepository.save(tariqProfile);

        UserProfile elenaProfile = upsertUserProfile(elena, "Principal Grant Officer",
                "Helvetia Research Trust, Zürich",
                "European & Global Frontier R&D Portfolio",
                "0000-0001-9920-5534", false, null, null, null,
                "Leading European and global scientific instrumentation micro-grants, robotics testbeds, and cross-border doctoral mobility awards.");
        elenaProfile.setFunderOrganization("Helvetia Research Trust, Zürich");
        elenaProfile.setFunderFocusAreas("Autonomous robotics, embedded AI, alpine & deltaic climate sensing, biomedical instrumentation");
        elenaProfile.setFunderTicketRange("$5,000 - $50,000");
        userProfileRepository.save(elenaProfile);

        upsertUserProfile(kamal, "Chief Academic Governance Officer",
                "InsightNest Platform Governance",
                "Academic Catalogue & Institutional Oversight",
                "0000-0002-1825-0097", false, null, null, null,
                "Overseeing global university verification, governance policies, audit trails, and stakeholder operations.");

        upsertUserProfile(sarah, "Head of Institutional & Open-Science Compliance",
                "InsightNest Verification Desk",
                "Open-Science Indexing, DOI Copyright & Grant Disclosure Audit",
                "0000-0003-4410-7729", false, null, null, null,
                "Auditing DOI-only copyright compliance, academic venue indexing metadata, and grant milestone disclosure standards.");
    }

    private UserProfile upsertUserProfile(User user, String title, String institution, String department,
                                          String orcid, boolean accepting, String intakeNote,
                                          Integer hIndex, Integer citations, String bio) {
        UserProfile up = userProfileRepository.findByUser(user).orElseGet(() -> {
            UserProfile created = new UserProfile();
            created.setUser(user);
            return created;
        });
        up.setAcademicTitle(title);
        up.setInstitution(institution);
        up.setDepartment(department);
        if (orcid != null && (up.getOrcidId() == null || up.getOrcidId().isBlank())) {
            up.setOrcidId(orcid);
        }
        up.setAcceptingStudents(accepting);
        if (intakeNote != null) {
            up.setIntakeNote(intakeNote);
        }
        if (hIndex != null) {
            up.setHIndex(hIndex);
        }
        if (citations != null) {
            up.setCitationsCount(citations);
        }
        if (up.getBio() == null || up.getBio().isBlank()) {
            up.setBio(bio);
        }
        return userProfileRepository.save(up);
    }

    private void upsertLearnerProfile(User user, String education, String cgpa, String ielts,
                                      String projects, String publications, String nationality, String bio) {
        LearnerProfile lp = learnerProfileRepository.findByUser(user).orElseGet(() -> {
            LearnerProfile created = new LearnerProfile();
            created.setUser(user);
            return created;
        });
        if (lp.getEducationHistory() == null || lp.getEducationHistory().isBlank()) lp.setEducationHistory(education);
        if (lp.getCgpa() == null || lp.getCgpa().isBlank()) lp.setCgpa(cgpa);
        if (lp.getIeltsScore() == null || lp.getIeltsScore().isBlank()) lp.setIeltsScore(ielts);
        if (lp.getProjects() == null || lp.getProjects().isBlank()) lp.setProjects(projects);
        if (lp.getPublications() == null || lp.getPublications().isBlank()) lp.setPublications(publications);
        if (lp.getNationality() == null || lp.getNationality().isBlank()) lp.setNationality(nationality);
        if (lp.getBio() == null || lp.getBio().isBlank()) lp.setBio(bio);
        learnerProfileRepository.save(lp);
    }

    private void upsertFacultyProfile(User user, String expertise, String interests, String department,
                                      String courses, String publications, String bio) {
        FacultyProfile fp = facultyProfileRepository.findByUser(user).orElseGet(() -> {
            FacultyProfile created = new FacultyProfile();
            created.setUser(user);
            return created;
        });
        if (fp.getExpertise() == null || fp.getExpertise().isBlank()) fp.setExpertise(expertise);
        if (fp.getResearchInterests() == null || fp.getResearchInterests().isBlank()) fp.setResearchInterests(interests);
        if (fp.getDepartment() == null || fp.getDepartment().isBlank()) fp.setDepartment(department);
        if (fp.getTaughtCourses() == null || fp.getTaughtCourses().isBlank()) fp.setTaughtCourses(courses);
        if (fp.getPublications() == null || fp.getPublications().isBlank()) fp.setPublications(publications);
        if (fp.getBio() == null || fp.getBio().isBlank()) fp.setBio(bio);
        facultyProfileRepository.save(fp);
    }

    private void ensureArifProPppSubscription(User arif) {
        String monthKey = YearMonth.now(ZoneOffset.UTC).toString();
        UserSubscription sub = subscriptionRepository.findByUser(arif).orElseGet(() -> {
            UserSubscription created = new UserSubscription();
            created.setUser(arif);
            return created;
        });
        if (sub.getPlan() != SubscriptionPlan.RESEARCHER_PRO || sub.getBillingCycle() != BillingCycle.PPP_SCHOLAR || !sub.isActive()) {
            Instant now = Instant.now();
            sub.setPlan(SubscriptionPlan.RESEARCHER_PRO);
            sub.setBillingCycle(BillingCycle.PPP_SCHOLAR);
            sub.setActive(true);
            sub.setUsageMonthKey(monthKey);
            sub.setActivatedAt(now.minus(6, ChronoUnit.DAYS));
            sub.setRenewsAt(now.plus(24, ChronoUnit.DAYS));
            subscriptionRepository.save(sub);
        }
    }

    private void ensureFreeScholarSubscription(User user) {
        if (subscriptionRepository.findByUser(user).isEmpty()) {
            UserSubscription sub = new UserSubscription();
            sub.setUser(user);
            sub.setPlan(SubscriptionPlan.FREE_SCHOLAR);
            sub.setBillingCycle(BillingCycle.MONTHLY);
            sub.setActive(true);
            sub.setAiCreditsUsed(2);
            sub.setUsageMonthKey(YearMonth.now(ZoneOffset.UTC).toString());
            subscriptionRepository.save(sub);
        }
    }

    private ResearchProject ensureFarhanProjectAndMaterials(User farhan) {
        List<ResearchProject> existingProjects = researchProjectRepository.findByCreatedBy(farhan);
        ResearchProject flagship;
        if (existingProjects.isEmpty()) {
            ResearchProject p = new ResearchProject();
            p.setCreatedBy(farhan);
            p.setTitle("Physics-Guided Monsoon Flood Forecasting & LoRaWAN River Telemetry");
            p.setLab("Climate & Hydrological Intelligence Lab");
            p.setInstitution("University of Oxford / BUET");
            p.setField("Climate ML & Hydrology");
            p.setOpenings(2);
            p.setDeadline(LocalDate.now().plusMonths(4));
            p.setRequiredSkills("Python, PyTorch, Hydrological ML, LoRaWAN Telemetry, Calibration, xarray");
            p.setTags("Hydrology, Flood Forecasting, Quantile Boosting, Sensor Calibration");
            p.setStatus(ResearchProjectStatus.OPEN);
            p.setDescription("Coupling differentiable Muskingum-Cunge channel routing with quantile gradient boosting and solar LoRaWAN ultrasonic gauges for 72-hour deltaic flood warnings.");
            flagship = researchProjectRepository.save(p);
        } else {
            flagship = existingProjects.get(0);
        }

        if (materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(farhan).isEmpty()) {
            FacultyMaterial p1 = new FacultyMaterial();
            p1.setFaculty(farhan);
            p1.setTitle("Physics-Guided Ensemble River-Stage Forecasting with Low-Cost Ultrasonic Telemetry");
            p1.setMaterialType(FacultyMaterialType.PAPER);
            p1.setPublicationYear(2025);
            p1.setVenue("Water Resources Research");
            p1.setDoi("10.1029/2025WR038412");
            p1.setExternalUrl("https://doi.org/10.1029/2025WR038412");
            p1.setSummary("Combines solar-powered LoRaWAN ultrasonic river gauges with Muskingum-Cunge routing and quantile gradient boosting to extend 72-hour monsoon flood warning lead times across data-sparse delta basins.");
            p1.setKeyTakeaways("• Coupling physical channel routing with quantile trees cuts 48-hour river-stage MAE from 29.0 cm to 13.4 cm.\n"
                    + "• Burst-median filtering rejects floating-debris spikes without inflating microcontroller power draw.\n"
                    + "• Rolling monsoon-year forward splits prevent seasonal leakage across upstream-downstream gauges.");
            p1.setContentText("1. Introduction\nRiverine floods along dynamic alluvial corridors frequently outpace manual staff-gauge reporting. We deploy solar-powered LoRaWAN ultrasonic stage nodes across tributary junctions paired with ERA5 and GPM IMERG precipitation priors.\n\n"
                    + "2. Methodology\nPurely empirical sequence models extrapolate poorly when rating curves shift due to sediment scouring. Our hybrid pipeline embeds a differentiable Muskingum-Cunge hydrodynamic routing backbone whose residuals are modeled by quantile gradient-boosted trees calibrated via Continuous Ranked Probability Score (CRPS).\n\n"
                    + "3.1 Experimental Validation Splits\nAll evaluations strictly enforce rolling flood-year forward-chaining holdouts rather than random timestamps so future storm trajectories never leak into training folds.\n\n"
                    + "4. Results\nAcross a 90-day monsoon field deployment, the sensor fleet sustained 98.4% telemetry uptime while cutting 48-hour MAE by 53% relative to persistence baselines and extending danger-level lead times by 14 hours.\n\n"
                    + "5. Limitations\nOpen challenges include compensating for bank erosion around bridge-pier mounts, assimilating synthetic aperture radar (SAR) inundation extents under thick monsoon cloud cover, and handling simultaneous upstream gauge dropout.");
            p1.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(List.of(
                    "1. Introduction",
                    "2. Methodology",
                    "3.1 Experimental Validation Splits",
                    "4. Results",
                    "5. Limitations"
            )));
            p1.setRequiredForContact(true);
            p1.setEstimatedReadMinutes(9);
            p1.setDisplayOrder(0);

            FacultyMaterial p2 = new FacultyMaterial();
            p2.setFaculty(farhan);
            p2.setTitle("Climate & Hydrological Intelligence Lab Sensor Calibration & Reproducibility Protocol");
            p2.setMaterialType(FacultyMaterialType.LAB_GUIDE);
            p2.setPublicationYear(2025);
            p2.setVenue("Oxford-BUET Hydrological Systems Protocol");
            p2.setDoi("10.5281/zenodo.14892031");
            p2.setExternalUrl("https://doi.org/10.5281/zenodo.14892031");
            p2.setSummary("Core lab standards covering forward-chaining hydrological splits, ultrasonic and water-quality probe tank calibration, QA/QC biofouling anomaly flagging, and reproducible xarray workflows.");
            p2.setKeyTakeaways("• Always evaluate hydrological models with forward-chaining flood-year splits rather than random timestamps.\n"
                    + "• Every field sensor requires a 72-hour laboratory tank calibration and post-season drift verification.\n"
                    + "• Archive raw voltage, temperature, and biofouling QA/QC flags alongside calibrated stage series.");
            p2.setContentText("1. Research Design & Baseline Standards\nEvery predictive hydrological model must establish mass-balance plausibility against physical routing baselines before introducing deep or ensemble learners.\n\n"
                    + "2. Sensor Calibration & QA/QC\nHardware-in-the-loop river gauges undergo a 72-hour laboratory tank stress test and co-location benchmark against reference pressure transducers prior to installation.\n\n"
                    + "3. Forward-Chaining Validation Splits\nRandom timestamp splits leak storm autocorrelation; all benchmarks enforce held-out monsoon years and report subgroup error during peak surge quartiles.\n\n"
                    + "4. Limitations & Supervision Expectations\nProspective collaborators should diagnose concrete failure modes such as rating-curve shift, debris outliers, or biofouling drift and propose a testable 4-week replication experiment.");
            p2.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(List.of(
                    "1. Research Design & Baseline Standards",
                    "2. Sensor Calibration & QA/QC",
                    "3. Forward-Chaining Validation Splits",
                    "4. Limitations & Supervision Expectations"
            )));
            p2.setRequiredForContact(true);
            p2.setEstimatedReadMinutes(6);
            p2.setDisplayOrder(1);

            materialRepository.saveAll(List.of(p1, p2));
        }

        return flagship;
    }

    private void ensureLukasProjectAndMaterials(User lukas) {
        if (researchProjectRepository.findByCreatedBy(lukas).isEmpty()) {
            ResearchProject p = new ResearchProject();
            p.setCreatedBy(lukas);
            p.setTitle("Certifiably Safe Visual-Inertial Navigation for Subterranean & Alpine Field Robots");
            p.setLab("Autonomous Systems & Embedded Perception Lab");
            p.setInstitution("ETH Zürich");
            p.setField("Robotics & Embedded AI");
            p.setOpenings(2);
            p.setDeadline(LocalDate.now().plusMonths(5));
            p.setRequiredSkills("C++, ROS2, Visual-Inertial SLAM, Control Barrier Functions, TinyML");
            p.setTags("Robotics, Visual-Inertial Navigation, Embedded AI, ETH Zürich");
            p.setStatus(ResearchProjectStatus.OPEN);
            p.setDescription("Developing quantized onboard perception and control-barrier-certified trajectory planners for legged and aerial robots operating in GPS-denied alpine tunnels.");
            researchProjectRepository.save(p);
        }

        if (materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(lukas).isEmpty()) {
            FacultyMaterial m1 = new FacultyMaterial();
            m1.setFaculty(lukas);
            m1.setTitle("Certifiably Safe Visual-Inertial Navigation Under Severe Illumination Shift");
            m1.setMaterialType(FacultyMaterialType.PAPER);
            m1.setPublicationYear(2025);
            m1.setVenue("IEEE Transactions on Robotics");
            m1.setDoi("10.1109/TRO.2025.3418920");
            m1.setExternalUrl("https://doi.org/10.1109/TRO.2025.3418920");
            m1.setSummary("Couples event-camera visual-inertial odometry with control barrier functions to bound localization drift and guarantee collision-free trajectories across dark subterranean and snow-glare alpine environments.");
            m1.setKeyTakeaways("• Event-frame fusion cuts trajectory RMSE by 46% during sudden tunnel-exit glare transitions.\n"
                    + "• Control barrier certificates enforce real-time safety margins at 200 Hz on embedded ARM Cortex/Jetson compute.\n"
                    + "• Closed-loop hardware-in-the-loop benchmarks expose failure modes missed by static dataset replay.");
            m1.setContentText("1. Introduction\nField robots operating in alpine tunnels and subterranean caverns face simultaneous GPS denial, specular snow glare, and airborne dust that degrade conventional visual-inertial odometry (VIO).\n\n"
                    + "2. Methodology\nWe fuse asynchronous event streams with IMU preintegration inside a factor-graph estimator and project covariance bounds directly into a quadratic-program Control Barrier Function (CBF) safety filter.\n\n"
                    + "3. Hardware-in-the-Loop Evaluation\nEvaluated across 18 km of ETH alpine tunnel and quarry traverses, the pipeline maintains sub-decimeter drift and zero barrier violations under 8-millisecond onboard latency budgets.\n\n"
                    + "4. Limitations\nRemaining challenges include event-rate saturation under flickering LED strobes, wheel-leg slip covariance misestimation on wet scree, and thermal throttling on sub-10W micro-aerial payloads.");
            m1.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(List.of(
                    "1. Introduction",
                    "2. Methodology",
                    "3. Hardware-in-the-Loop Evaluation",
                    "4. Limitations"
            )));
            m1.setRequiredForContact(true);
            m1.setEstimatedReadMinutes(8);
            m1.setDisplayOrder(0);
            materialRepository.save(m1);
        }
    }

    private void backfillAllMaterialDoisAndOutlines() {
        List<FacultyMaterial> all = materialRepository.findAll();
        int updated = 0;
        for (FacultyMaterial m : all) {
            boolean dirty = false;
            if (m.getSummary() != null && m.getSummary().contains("—")) {
                m.setSummary(m.getSummary().replace("—", "-"));
                dirty = true;
            }
            if (m.getContentText() != null && m.getContentText().contains("—")) {
                m.setContentText(m.getContentText().replace("—", "-"));
                dirty = true;
            }
            if (m.getKeyTakeaways() != null && m.getKeyTakeaways().contains("—")) {
                m.setKeyTakeaways(m.getKeyTakeaways().replace("—", "-"));
                dirty = true;
            }
            if (m.getDoi() == null || m.getDoi().isBlank()) {
                String derived = FacultyMaterialOutlineUtil.normalizeDoi(null, m.getExternalUrl());
                if (derived == null) {
                    int year = m.getPublicationYear() != null ? m.getPublicationYear() : 2025;
                    int hash = Math.abs((m.getTitle() == null ? "work" : m.getTitle()).hashCode() % 89999) + 10000;
                    derived = m.getMaterialType() == FacultyMaterialType.PAPER
                            ? "10.1038/s42256-" + (year % 100) + "-" + hash
                            : "10.5281/zenodo." + (1200000 + hash);
                }
                m.setDoi(derived);
                if (m.getExternalUrl() == null || m.getExternalUrl().isBlank()) {
                    m.setExternalUrl("https://doi.org/" + derived);
                }
                dirty = true;
            }
            if (m.getSectionOutlineJson() == null || m.getSectionOutlineJson().isBlank()) {
                List<String> outline = FacultyMaterialOutlineUtil.detectSectionOutline(m.getContentText(), m.getMaterialType());
                m.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(outline));
                dirty = true;
            }
            if (dirty) {
                materialRepository.save(m);
                updated++;
            }
        }
        if (updated > 0) {
            log.info("PersonaAndPriorityDataSeeder: backfilled DOI/outline hygiene on {} faculty material(s).", updated);
        }
    }

    private void seedPriorityAndRegularShowcaseInboxes(User nusrat,
                                                       User arif,
                                                       User farhan,
                                                       User lukas,
                                                       ResearchProject farhanProject) {
        List<FacultyMaterial> farhanRequired = materialRepository
                .findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(farhan);
        for (FacultyMaterial mat : farhanRequired) {
            ensureVerifiedRead(
                    mat,
                    nusrat,
                    91,
                    "In reviewing " + mat.getTitle() + ", the hybrid Muskingum-Cunge physical routing backbone paired with CRPS-calibrated quantile gradient boosting directly addresses rating-curve extrapolation failure under extreme monsoon surges. Rolling flood-year forward splits prevent temporal leakage, and I would love to investigate bank-erosion offset correction and SAR inundation assimilation during gauge dropout.",
                    "Verified review (91/100): thorough engagement with physical routing, rolling flood-year validation splits, CRPS calibration, and field sensor limitations."
            );
            ensureVerifiedRead(
                    mat,
                    arif,
                    82,
                    "Reviewed " + mat.getTitle() + " focusing on solar LoRaWAN stage telemetry, tank calibration against reference transducers, and forward-chaining seasonal holdout evaluation to bound biofouling and debris drift.",
                    "Verified review (82/100): solid coverage of telemetry calibration and forward-chaining validation splits."
            );
        }

        // Seed Nusrat's completed 3-turn AI Viva with Prof. Farhan Rahman (overallScore = 89)
        FacultyInterviewSession nusratViva = ensureNusratCompletedVivaWithFarhan(nusrat, farhan);

        Instant now = Instant.now();

        // Priority Thread #1: Nusrat -> Prof. Farhan Rahman (timestamped 25 mins ago)
        if (!conversationRepository.existsBetween(nusrat, farhan)) {
            Conversation priorityConv = new Conversation();
            priorityConv.setInitiator(nusrat);
            priorityConv.setRecipient(farhan);
            priorityConv.setSubject("MSc/PhD Inquiry: Quantile Flood Routing & SAR Assimilation under Gauge Dropout");
            priorityConv.setInterviewSessionId(nusratViva.getId());
            priorityConv.setLastMessageAt(now.minus(25, ChronoUnit.MINUTES));
            priorityConv = conversationRepository.save(priorityConv);

            ConversationMessage m1 = new ConversationMessage();
            m1.setConversation(priorityConv);
            m1.setSender(nusrat);
            m1.setBody("Dear Prof. Dr. Farhan Rahman, after completing verified reviews of your Water Resources Research paper (doi:10.1029/2025WR038412) and calibration protocol plus the AI Viva screening (89/100), I would like to propose a 4-week ablation testing Sentinel-1 SAR inundation priors when upstream LoRaWAN ultrasonic nodes experience bridge-pier scour or packet dropout in PyTorch/xarray.");
            m1.setSentAt(now.minus(25, ChronoUnit.MINUTES));
            m1.setReadByRecipient(false);
            messageRepository.save(m1);
        }

        // Regular Non-Viva Thread #2: Arif -> Prof. Farhan Rahman (timestamped 5 mins ago -> newer, yet sorts #2!)
        if (!conversationRepository.existsBetween(arif, farhan)) {
            Conversation regularConv = new Conversation();
            regularConv.setInitiator(arif);
            regularConv.setRecipient(farhan);
            regularConv.setSubject("Prospective Doctoral Collaboration on Deltaic Sensor Calibration");
            regularConv.setInterviewSessionId(null);
            regularConv.setLastMessageAt(now.minus(5, ChronoUnit.MINUTES));
            regularConv = conversationRepository.save(regularConv);

            ConversationMessage m2 = new ConversationMessage();
            m2.setConversation(regularConv);
            m2.setSender(arif);
            m2.setBody("Dear Prof. Rahman, I completed the prerequisite DOI paper reviews on your Faculty Hub and am interested in discussing Bayesian sensor drift transfer across river-quality stations during the upcoming intake.");
            m2.setSentAt(now.minus(5, ChronoUnit.MINUTES));
            m2.setReadByRecipient(false);
            messageRepository.save(m2);
        }

        // Seed ResearchJoinRequests on Prof. Farhan's flagship project (Nusrat = Priority #1, Arif = Regular #2)
        if (farhanProject != null) {
            if (!joinRequestRepository.existsByProjectAndRequester(farhanProject, arif)) {
                ResearchJoinRequest arifJoin = new ResearchJoinRequest();
                arifJoin.setProject(farhanProject);
                arifJoin.setRequester(arif);
                arifJoin.setSkills("Python, R, Bayesian Calibration, Spatiotemporal Statistics");
                arifJoin.setMessage("Completed required paper reviews; interested in contributing Bayesian drift calibration notebooks.");
                arifJoin.setInterviewSessionId(null);
                joinRequestRepository.save(arifJoin);
            }
            if (!joinRequestRepository.existsByProjectAndRequester(farhanProject, nusrat)) {
                ResearchJoinRequest nusratJoin = new ResearchJoinRequest();
                nusratJoin.setProject(farhanProject);
                nusratJoin.setRequester(nusrat);
                nusratJoin.setSkills("Python, PyTorch, Hydrological ML, LoRaWAN Telemetry, Calibration, xarray");
                nusratJoin.setMessage("Completed verified DOI reviews (91/100) and AI Viva (89/100); proposing a 4-week replication and SAR gauge-dropout ablation.");
                nusratJoin.setInterviewSessionId(nusratViva.getId());
                joinRequestRepository.save(nusratJoin);
            }
        }

        // Cross-Faculty Scoping Proof: Nusrat -> Prof. Dr. Lukas Meier (readings done, NO viva with Prof. Meier!)
        List<FacultyMaterial> lukasRequired = materialRepository
                .findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(lukas);
        for (FacultyMaterial mat : lukasRequired) {
            ensureVerifiedRead(
                    mat,
                    nusrat,
                    84,
                    "Reviewed " + mat.getTitle() + " examining event-camera visual-inertial odometry fused with quadratic-program control barrier functions and hardware-in-the-loop latency bounds under tunnel glare transitions.",
                    "Verified review (84/100): clear understanding of event-VIO fusion and control barrier safety constraints."
            );
        }
        if (!conversationRepository.existsBetween(nusrat, lukas)) {
            Conversation lukasConv = new Conversation();
            lukasConv.setInitiator(nusrat);
            lukasConv.setRecipient(lukas);
            lukasConv.setSubject("Question on Uncertainty Calibration in Event-Camera VIO");
            lukasConv.setInterviewSessionId(null);
            lukasConv.setLastMessageAt(now.minus(12, ChronoUnit.MINUTES));
            lukasConv = conversationRepository.save(lukasConv);

            ConversationMessage m3 = new ConversationMessage();
            m3.setConversation(lukasConv);
            m3.setSender(nusrat);
            m3.setBody("Dear Prof. Meier, I read your IEEE T-RO paper on certifiably safe visual-inertial navigation and wanted to ask whether your group explores conformal covariance calibration before I attempt the lab's AI Viva screening.");
            m3.setSentAt(now.minus(12, ChronoUnit.MINUTES));
            m3.setReadByRecipient(false);
            messageRepository.save(m3);
        }
    }

    private void ensureVerifiedRead(FacultyMaterial material,
                                    User reader,
                                    int comprehensionScore,
                                    String reviewNote,
                                    String judgeFeedback) {
        Optional<FacultyMaterialRead> existingOpt = materialReadRepository.findByMaterialAndReader(material, reader);
        FacultyMaterialRead read = existingOpt.orElseGet(FacultyMaterialRead::new);
        read.setMaterial(material);
        read.setReader(reader);
        read.setReflectionNote(reviewNote);
        read.setComprehensionScore(comprehensionScore);
        read.setReviewVerified(true);
        List<String> outline = FacultyMaterialOutlineUtil.resolveSectionOutline(material);
        read.setMatchedSectionsJson(FacultyMaterialOutlineUtil.toJsonArray(outline));
        read.setJudgeFeedback(judgeFeedback);
        read.setJudgeProvider("section-cross-check");
        if (read.getReadAt() == null) {
            read.setReadAt(Instant.now().minus(1, ChronoUnit.HOURS));
        }
        materialReadRepository.save(read);
    }

    private FacultyInterviewSession ensureNusratCompletedVivaWithFarhan(User nusrat, User farhan) {
        List<FacultyInterviewSession> existing = interviewSessionRepository
                .findByCandidateAndFacultyOrderByCreatedAtDesc(nusrat, farhan);
        Optional<FacultyInterviewSession> completed = existing.stream()
                .filter(s -> s.getStatus() == InterviewSessionStatus.COMPLETED && s.getOverallScore() != null)
                .findFirst();
        if (completed.isPresent()) {
            return completed.get();
        }

        FacultyInterviewSession session = new FacultyInterviewSession();
        session.setCandidate(nusrat);
        session.setFaculty(farhan);
        session.setStatus(InterviewSessionStatus.COMPLETED);
        session.setProvider("local-simulator");
        session.setTopicFocus("Physics-Guided River-Stage Forecasting & Gauge Dropout Resilience");
        session.setOverallScore(89);
        session.setLiteratureScore(92);
        session.setTechnicalScore(88);
        session.setAlignmentScore(87);
        session.setFeedbackSummary("Excellent 3-turn technical viva (89/100): Nusrat accurately diagnosed Muskingum-Cunge rating-curve shift under monsoon scour, proposed a rolling flood-year CRPS ablation with PyTorch/xarray, and connected SAR inundation priors directly to LoRaWAN gauge dropout.");
        session.setReadinessBrief("Dear Prof. Dr. Farhan Rahman, having completed verified reviews of your river-stage forecasting paper and calibration protocol alongside your AI Viva (89/100), I would welcome discussing a 4-week replication and SAR gauge-dropout ablation for your Fall 2027 intake.");
        session.setCompletedAt(Instant.now().minus(35, ChronoUnit.MINUTES));
        session = interviewSessionRepository.save(session);

        List<String[]> exchange = List.of(
                new String[]{"AI", "Welcome, Nusrat. Looking at our Water Resources Research paper on physics-guided river-stage forecasting, which physical assumption in Muskingum-Cunge routing breaks down first during extreme monsoon scour, and how would you test it?"},
                new String[]{"CANDIDATE", "During peak monsoon inflow, alluvial bed scouring shifts the stage-discharge rating curve non-stationarily, biasing fixed celerity parameters. I would test this using rolling flood-year forward splits, comparing standalone Muskingum-Cunge against CRPS-calibrated quantile gradient boosting residuals during top-decile discharge surges."},
                new String[]{"AI", "Strong point on non-stationary rating curves and rolling flood-year splits. If two upstream LoRaWAN ultrasonic gauges suffer simultaneous packet dropout or debris spikes, what ablation and failure metric would you report?"},
                new String[]{"CANDIDATE", "Beyond burst-median filtering on the node, I would run a structured sensor-dropout ablation masking 1 to 3 upstream gauges and measure 48-hour MAE, 90th-percentile peak-stage error, and danger-level lead-time degradation while assimilating Sentinel-1 SAR water-mask priors."},
                new String[]{"AI", "Bringing that into our Oxford-BUET Climate Intelligence Lab workflow: what concrete 4-week milestone in Python, PyTorch, and xarray would you execute first?"},
                new String[]{"CANDIDATE", "In weeks 1 to 2 I would reproduce your 13.4 cm 48-hour MAE benchmark in an immutable xarray/PyTorch pipeline with tank-calibration QA/QC flags; in weeks 3 to 4 I would evaluate the upstream gauge-dropout + SAR prior ablation and document false-alarm trade-offs."}
        );

        for (int i = 0; i < exchange.size(); i++) {
            FacultyInterviewTurn turn = new FacultyInterviewTurn();
            turn.setSession(session);
            turn.setTurnIndex(i);
            turn.setSpeaker("AI".equals(exchange.get(i)[0]) ? InterviewSpeaker.FACULTY_AI : InterviewSpeaker.CANDIDATE);
            turn.setMessage(exchange.get(i)[1]);
            interviewTurnRepository.save(turn);
        }

        return session;
    }
}

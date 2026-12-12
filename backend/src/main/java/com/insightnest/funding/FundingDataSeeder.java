package com.insightnest.funding;

import com.insightnest.config.DemoFunderSeeder;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.saved.SavedItemType;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Component
@Order(35)
public class FundingDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(FundingDataSeeder.class);

    private final FundingCampaignRepository campaignRepository;
    private final FundingPledgeRepository pledgeRepository;
    private final FundingLabUpdateRepository labUpdateRepository;
    private final FundingNdaAccessRepository ndaAccessRepository;
    private final SavedItemRepository savedItemRepository;
    private final UserRepository userRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final FundingDisclosureService disclosureService;

    public FundingDataSeeder(
            FundingCampaignRepository campaignRepository,
            FundingPledgeRepository pledgeRepository,
            FundingLabUpdateRepository labUpdateRepository,
            FundingNdaAccessRepository ndaAccessRepository,
            SavedItemRepository savedItemRepository,
            UserRepository userRepository,
            ResearchProjectRepository researchProjectRepository,
            FundingDisclosureService disclosureService
    ) {
        this.campaignRepository = campaignRepository;
        this.pledgeRepository = pledgeRepository;
        this.labUpdateRepository = labUpdateRepository;
        this.ndaAccessRepository = ndaAccessRepository;
        this.savedItemRepository = savedItemRepository;
        this.userRepository = userRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.disclosureService = disclosureService;
    }

    @Override
    @Transactional
    public void run(String... args) {
        boolean flagshipSeeded = campaignRepository.findAll().stream()
                .map(FundingCampaign::getTitle)
                .filter(title -> title != null)
                .anyMatch(title -> title.equalsIgnoreCase("Jamuna Basin Open Flood-Warning Sensor Array")
                        || title.equalsIgnoreCase("Iron-Modified Ceramic Core for Rural Arsenic Filtration"));
        if (flagshipSeeded) {
            backfillNdaDisclosureTiers();
            ensureDemoFunderPortfolio();
            return;
        }

        List<User> allUsers = userRepository.findAll();
        if (allUsers.isEmpty()) {
            log.info("FundingDataSeeder skipped: no users found in database yet.");
            return;
        }

        List<User> faculty = allUsers.stream()
                .filter(u -> u.getRoles() != null && u.getRoles().contains(Role.FACULTY))
                .toList();
        List<User> learners = allUsers.stream()
                .filter(u -> u.getRoles() != null && u.getRoles().contains(Role.LEARNER))
                .toList();

        User farhan = findByEmailOrFallback(allUsers, "farhan.rahman@insightnest.com", faculty, 0);
        User sabina = findByEmailOrFallback(allUsers, "sabina.yasmin@insightnest.com", faculty, 1);
        User tasnim = findByEmailOrFallback(allUsers, "tasnim.ferdous@insightnest.com", faculty, 2);
        User anisur = findByEmailOrFallback(allUsers, "anisur.chowdhury@insightnest.com", faculty, 3);
        User nazneen = findByEmailOrFallback(allUsers, "nazneen.sultana@insightnest.com", faculty, 4);
        User kamrul = findByEmailOrFallback(allUsers, "kamrul.mazumder@insightnest.com", faculty, 5);

        User backer1 = findByEmailOrFallback(allUsers, "nusrat.jahan@insightnest.com", learners, 0);
        User backer2 = findByEmailOrFallback(allUsers, "rafiul.islam@insightnest.com", learners, 1);
        User backer3 = findByEmailOrFallback(allUsers, "imran.chowdhury@insightnest.com", learners, 2);
        User backer4 = findByEmailOrFallback(allUsers, "tanjila.akter@insightnest.com", learners, 3);

        List<ResearchProject> projects = researchProjectRepository.findAll();

        // 1. 100% OPEN_SCIENCE (All 7 disclosure pillars, public)
        FundingCampaign c1 = new FundingCampaign();
        c1.setTitle("Jamuna Basin Open Flood-Warning Sensor Array");
        c1.setTagline("Solar-powered ultrasonic river-level nodes streaming open 72-hour ensemble flood forecasts to Sirajganj and Kurigram.");
        c1.setField("Earth Sciences");
        c1.setInstitution("BUET");
        c1.setLab("Climate Intelligence Lab");
        c1.setResearcher(farhan);
        c1.setLinkedProject(findProject(projects, "flood", 0));
        c1.setGoalAmountUsd(new BigDecimal("18000.00"));
        c1.setDeadline(LocalDate.now().plusDays(42));
        c1.setImageUrl("https://images.unsplash.com/photo-1547683905-f686c993aae5?auto=format&fit=crop&w=1200&q=80");
        c1.setPublicSummary(
                "Riverine floods displace over 1.2 million residents in northern Bangladesh every monsoon. We are deploying 18 low-cost LoRaWAN ultrasonic stage gauges along the Jamuna tributaries and pairing them with an open probabilistic hydrological model calibrated on 12 years of rainfall and satellite discharge records. Every reading, model checkpoint, and verification score will publish in real time under CC-BY-4.0."
        );
        c1.setBudgetBreakdownJson("""
                [
                  {"category":"Field Hardware & Enclosures","amountUsd":7200,"rationale":"18 solar LoRaWAN ultrasonic river-level gauges, IP67 housings, and mounting poles at $400/node."},
                  {"category":"Telemetry & Cloud Storage","amountUsd":2400,"rationale":"24-month cellular backhaul gateways and archival object storage for raw 5-minute time series."},
                  {"category":"Field Calibration & Travel","amountUsd":4600,"rationale":"Boat survey calibration trips across Sirajganj, Kurigram, and Sylhet plus local technician stipends."},
                  {"category":"Student Research Fellowships","amountUsd":3800,"rationale":"Two graduate research assistants maintaining the validation pipeline and open forecast API."}
                ]
                """);
        c1.setMilestonesJson("""
                [
                  {"phase":"Phase 1","title":"Bench Calibration & Waterproofing","targetAmountUsd":5000,"deliverable":"Calibrated sensor firmware + lab accuracy report within +/- 1.2 cm.","completed":true},
                  {"phase":"Phase 2","title":"Monsoon Corridor Deployment (18 Nodes)","targetAmountUsd":12000,"deliverable":"Live telemetry feed + station metadata published on Zenodo.","completed":false},
                  {"phase":"Phase 3","title":"72-Hour Ensemble Forecast Verification","targetAmountUsd":18000,"deliverable":"Peer-reviewed benchmark + SMS alert integration with district agencies.","completed":false}
                ]
                """);
        c1.setMethodologyDisclosure(
                "Each gauge samples water surface distance at 1 Hz over a 30-second burst every 10 minutes, applying median outlier rejection against floating debris. Forecasts combine a physics-guided Muskingum-Cunge routing backbone with quantile gradient-boosted trees trained on ERA5 precipitation, GPM IMERG near-real-time rainfall, and upstream station lags. Backtesting uses rolling monsoon-year cross-validation (2015-2024) with CRPS and Brier skill scores."
        );
        c1.setEthicsAndRisksDisclosure(
                "No human-subjects personal data is collected. Primary operational risks include riverbank erosion washing out mounts and false-alarm fatigue. All stations are mounted on concrete bridge piers with local Union Parishad authorization, and public alerts are co-validated with Bangladesh Water Development Board thresholds before dissemination."
        );
        c1.setPreliminaryFindings(
                "A 4-node pilot in Sirajganj during the 2025 pre-monsoon achieved 98.4% uptime over 90 days and reduced 48-hour water-level MAE from 29 cm to 13.4 cm compared with gauge-only persistence baselines. Lead time for danger-level crossings improved by 14 hours on average."
        );
        c1.setDataRepoUrl("https://github.com/insightnest-labs/jamuna-open-flood-ml");
        c1.setNdaRequiredForDeepDetails(false);
        disclosureService.applyDisclosureScore(c1);
        c1 = campaignRepository.save(c1);
        seedPledge(c1, backer1, new BigDecimal("4500.00"), FundingType.MILESTONE_TRANCHE, "Phase 1: Bench Calibration", false, "Impressed by the open CRPS validation protocol.");
        seedPledge(c1, backer3, new BigDecimal("6200.00"), FundingType.LAB_SPONSORSHIP, "Phase 2: Monsoon Corridor Deployment", false, "Backing solar gauge hardware for Kurigram nodes.");
        seedPledge(c1, backer2, new BigDecimal("2150.00"), FundingType.MICRO_GRANT, null, true, "Keep the telemetry CC-BY-4.0.");
        seedLabUpdate(c1, farhan,
                "Bench waterproofing & 72-hour tank stress test passed",
                "Completed thermal cycling and 72-hour submersion testing on all 18 LoRaWAN ultrasonic enclosures. Updated firmware sleep draw to 18 microamps, extending battery autonomy to 11 overcast days.",
                "Sensor RMSE against laser reference measured 0.84 cm across a 6-meter dynamic range, beating our 1.2 cm target.",
                "$4,820 spent of $5,000 Phase 1 allocation (enclosures $3,640, ultrasonic transducers $1,180).",
                "Phase 2 field installation along 6 Sirajganj bridge piers starting next month.");

        // 2. 90% OPEN_SCIENCE with NDA-protected Deep Technical Dossier (all except open dataRepoUrl, or all 7 = 100% NDA; let's omit dataRepoUrl for 90% pending patent filing!)
        FundingCampaign c2 = new FundingCampaign();
        c2.setTitle("Iron-Modified Ceramic Core for Rural Arsenic Filtration");
        c2.setTagline("Sub-$12 household gravity filter core engineered from local Rajshahi clay and zero-valent iron biochar.");
        c2.setField("Environmental Engineering");
        c2.setInstitution("University of Dhaka");
        c2.setLab("Clean Water Materials Lab");
        c2.setResearcher(anisur);
        c2.setLinkedProject(findProject(projects, "water", 1));
        c2.setGoalAmountUsd(new BigDecimal("24000.00"));
        c2.setDeadline(LocalDate.now().plusDays(55));
        c2.setImageUrl("https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=1200&q=80");
        c2.setPublicSummary(
                "Over 19 million rural residents still draw groundwater exceeding WHO arsenic guidelines (10 ppb). Existing adsorption media rely on imported ferric hydroxide resins that double household replacement costs. Our team developed a sintered red-clay ceramic core doped with rice-husk iron biochar that removes both As(III) and As(V) below 5 ppb for 4,500 liters before regeneration. Deep sintering recipes and ICP-MS pilot assays are available inside our 1-click NDA Technical Dossier while our university technology-transfer office finalizes humanitarian open-licensing terms."
        );
        c2.setBudgetBreakdownJson("""
                [
                  {"category":"ICP-MS & Water Assay Testing","amountUsd":8500,"rationale":"Accredited third-party arsenic, iron, and coliform testing across 120 household tube wells."},
                  {"category":"Kiln Fabrication & Ceramic Molds","amountUsd":6800,"rationale":"Precision steel press molds and pilot firing of 250 filter cartridges with local potters."},
                  {"category":"Field Distribution & Monitoring","amountUsd":5200,"rationale":"6-month longitudinal household adoption study in Rajshahi and Chapainawabganj."},
                  {"category":"Open Humanitarian Patent & QA Docs","amountUsd":3500,"rationale":"Safety leachate certification and manufacturing SOP manuals for NGO partners."}
                ]
                """);
        c2.setMilestonesJson("""
                [
                  {"phase":"Phase 1","title":"Accelerated Column Breakthrough Validation","targetAmountUsd":8000,"deliverable":"Third-party ICP-MS curves for As(III)/As(V) at pH 6.5-8.2.","completed":true},
                  {"phase":"Phase 2","title":"120-Household Rural Field Trial","targetAmountUsd":17000,"deliverable":"Bi-weekly effluent compliance report & user flow-rate logs.","completed":false},
                  {"phase":"Phase 3","title":"Artisan Kiln Transfer Kit","targetAmountUsd":24000,"deliverable":"Open humanitarian license + QC test kit for village potter cooperatives.","completed":false}
                ]
                """);
        c2.setMethodologyDisclosure(
                "Clay-biochar composites are formulated at 78:14:8 weight ratio (illitic Rajshahi clay, FeCl3-impregnated rice-husk biochar pyrolyzed at 550 C under N2, and sieved sawdust porogen 180-250 um). Green cores are pressed at 12 MPa and fired under reducing-to-oxidizing ramp at 880 C for 3.5 hours to preserve nano-scale goethite/maghemite sorption sites without vitrifying interconnected 1.4 um pores. Breakthrough is evaluated via RSSCT columns spiked with 250 ppb As(III) and competing phosphate/silicate ions."
        );
        c2.setEthicsAndRisksDisclosure(
                "IRB protocol #DU-ENV-2025-19 approved for household water monitoring. Spent filter cartridges concentrate arsenic and must never enter agricultural compost; our trial includes a mandatory 1-for-1 cartridge swap where spent cores are encapsulated in cement stabilization blocks tested under TCLP leachate limits."
        );
        c2.setPreliminaryFindings(
                "40-household pilot cartridges averaged 3.1 ppb effluent arsenic from 180-310 ppb influent groundwater over 16 weeks (98.6% removal) at a gravity flow rate of 1.9 L/hour. Unit production cost at a village kiln reached $9.40 per core."
        );
        c2.setDataRepoUrl("https://osf.io/insightnest-rajshahi-ceramic-arsenic-assay");
        c2.setNdaRequiredForDeepDetails(true);
        disclosureService.applyDisclosureScore(c2);
        c2 = campaignRepository.save(c2);
        seedPledge(c2, backer4, new BigDecimal("8500.00"), FundingType.MILESTONE_TRANCHE, "Phase 1: Breakthrough Validation", false, "Reviewed the NDA dossier — the biochar sintering curve is remarkably clean.");
        seedPledge(c2, backer1, new BigDecimal("3200.00"), FundingType.LAB_SPONSORSHIP, "Phase 2: 120-Household Rural Field Trial", true, null);
        seedLabUpdate(c2, anisur,
                "Third-party ICP-MS phosphate competition assay complete",
                "Completed competing-ion testing at 4 mg/L dissolved phosphate and 35 mg/L silica to reflect worst-case Ganges delta groundwater chemistry.",
                "Effluent arsenic stayed below 6.4 ppb through 4,100 bed volumes, confirming field durability before swap-out.",
                "$7,940 spent on accredited lab assays and ceramic press dies.",
                "Shipping 120 numbered pilot cartridges to Rajshahi field coordinators.");

        // 3. 85% VERIFIED (Levels 1 + 2a + 2b + 3a + 3b + 4b, no preliminaryFindings yet)
        FundingCampaign c3 = new FundingCampaign();
        c3.setTitle("Bangla Academic & Admissions Open NLP Benchmark");
        c3.setTagline("25,000 human-annotated Bangla academic queries, scholarship rubrics, and citation-grounded explanations.");
        c3.setField("Computer Science");
        c3.setInstitution("SUST");
        c3.setLab("Language Technology Lab");
        c3.setResearcher(tasnim);
        c3.setLinkedProject(findProject(projects, "bangla", 2));
        c3.setGoalAmountUsd(new BigDecimal("12000.00"));
        c3.setDeadline(LocalDate.now().plusDays(35));
        c3.setImageUrl("https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=1200&q=80");
        c3.setPublicSummary(
                "First-generation university applicants across South Asia often navigate admissions, research outreach, and scholarship rules in Bangla, yet open NLP benchmarks overwhelmingly evaluate news headlines rather than high-stakes educational reasoning. We are curating an open, double-annotated 25,000-example Bangla corpus covering admission eligibility, research paper summarization, and code-switched academic counseling — freely released on Hugging Face with full annotation guidelines."
        );
        c3.setBudgetBreakdownJson("""
                [
                  {"category":"Trained Student Annotator Stipends","amountUsd":6400,"rationale":"16 trained Bangla linguistics & CS annotators compensated fairly per validated batch."},
                  {"category":"Inter-Annotator Adjudication","amountUsd":2100,"rationale":"Senior doctoral editors resolving disagreements and auditing bias/hallucination edge cases."},
                  {"category":"Evaluation Compute & Baselines","amountUsd":2300,"rationale":"GPU hours for fine-tuning and publishing open BanglaBERT, mDeBERTa, and small-LLM baselines."},
                  {"category":"Open Dataset Release & Workshop","amountUsd":1200,"rationale":"Documentation, datasheet for datasets, and open Bangla NLP reproducibility tutorial."}
                ]
                """);
        c3.setMilestonesJson("""
                [
                  {"phase":"Phase 1","title":"Annotation Schema & Pilot 3k Batch","targetAmountUsd":3500,"deliverable":"Published annotation manual + Cohen kappa >= 0.82 report.","completed":true},
                  {"phase":"Phase 2","title":"Full 25k Corpus & Code-Switched Split","targetAmountUsd":9000,"deliverable":"MIT/CC-BY-4.0 Hugging Face dataset + contamination audit.","completed":false},
                  {"phase":"Phase 3","title":"Baseline Leaderboard & Paper","targetAmountUsd":12000,"deliverable":"Open evaluation harness + ACL/EMNLP submission preprint.","completed":false}
                ]
                """);
        c3.setMethodologyDisclosure(
                "Every utterance undergoes two independent blind annotations for intent, factual grounding span, and dialect register (Standard Bangla, Banglish code-switching, regional phrasing), followed by adjudication whenever token F1 < 0.85. We enforce strict PII scrubbing using regex + manual audit and publish stratified dev/test splits isolating unseen universities and scholarship programs."
        );
        c3.setEthicsAndRisksDisclosure(
                "All student prompts are anonymized and collected with informed consent; no private transcript or ID numbers enter the corpus. Fair-wage annotator standards are documented in our Datasheet, and evaluation explicitly measures hallucinated deadline/funding advice."
        );
        c3.setPreliminaryFindings(null);
        c3.setDataRepoUrl("https://github.com/insightnest-labs/bangla-edu-nlp-benchmark");
        c3.setNdaRequiredForDeepDetails(false);
        disclosureService.applyDisclosureScore(c3);
        c3 = campaignRepository.save(c3);
        seedPledge(c3, backer2, new BigDecimal("2500.00"), FundingType.MICRO_GRANT, "Phase 1: Annotation Schema", false, "Thrilled to support fair stipends for Bangla NLP annotators.");
        seedPledge(c3, backer1, new BigDecimal("1800.00"), FundingType.MILESTONE_TRANCHE, "Phase 2: Full 25k Corpus", false, null);
        seedLabUpdate(c3, tasnim,
                "Pilot 3,000 queries annotated with 0.86 inter-annotator kappa",
                "Completed our 3,000-query double-annotation pilot covering scholarship eligibility and faculty cold-email drafting.",
                "Banglish code-switched queries made up 34% of authentic student submissions, prompting a dedicated evaluation slice.",
                "$3,150 disbursed to 8 annotators and 2 adjudication leads.",
                "Scaling annotation sprint to 12,000 examples across six university domains.");

        // 4. 75% VERIFIED (Levels 1 + 2a + 2b + 3a + 3b)
        FundingCampaign c4 = new FundingCampaign();
        c4.setTitle("Urban Micro-Climate & Maternal Heat Stress Registry");
        c4.setTagline("High-resolution indoor wet-bulb temperature logging across 150 low-income Dhaka dwellings paired with clinic outcomes.");
        c4.setField("Public Health");
        c4.setInstitution("BRAC University");
        c4.setLab("Urban Studies Centre");
        c4.setResearcher(sabina);
        c4.setLinkedProject(findProject(projects, "urban", 3));
        c4.setGoalAmountUsd(new BigDecimal("15500.00"));
        c4.setDeadline(LocalDate.now().plusDays(48));
        c4.setImageUrl("https://images.unsplash.com/photo-1597762333765-cbcd63dd8acc?auto=format&fit=crop&w=1200&q=80");
        c4.setPublicSummary(
                "Outdoor weather stations routinely underestimate indoor heat load inside corrugated-tin urban housing by 5 to 8 degrees Celsius. Our interdisciplinary public-health and building-physics team is placing calibrated indoor humidity/temperature loggers across 150 households in three Dhaka wards to quantify maternal heat exposure and test low-cost cool-roof reflective coatings."
        );
        c4.setBudgetBreakdownJson("""
                [
                  {"category":"Calibrated Indoor WBGT Loggers","amountUsd":6200,"rationale":"160 NIST-traceable indoor temperature/RH sensors with tamper-resistant cases."},
                  {"category":"Community Health Worker Stipends","amountUsd":4800,"rationale":"Bi-weekly household visits, consent follow-up, and clinic referral coordination."},
                  {"category":"Cool-Roof Intervention Materials","amountUsd":3000,"rationale":"High-albedo reflective roof coating for 40 randomly selected intervention dwellings."},
                  {"category":"Biostatistics & Spatial Mapping","amountUsd":1500,"rationale":"De-identified ward-level heat-island maps and open exposure summary tables."}
                ]
                """);
        c4.setMilestonesJson("""
                [
                  {"phase":"Phase 1","title":"Clinic Partnership & Sensor Calibration","targetAmountUsd":5000,"deliverable":"IRB clearance + 160 calibrated sensors deployed across 3 wards.","completed":true},
                  {"phase":"Phase 2","title":"Pre-Monsoon Peak Heat Monitoring","targetAmountUsd":11500,"deliverable":"90-day indoor vs outdoor WBGT exposure differential report.","completed":false},
                  {"phase":"Phase 3","title":"Cool-Roof RCT Impact Assessment","targetAmountUsd":15500,"deliverable":"Open policy brief for municipal health planners.","completed":false}
                ]
                """);
        c4.setMethodologyDisclosure(
                "Cluster-randomized stepped-wedge design across three high-density Dhaka wards. Continuous 15-minute indoor temperature and relative humidity traces are paired with Landsat/ECOSTRESS surface temperature and anonymized antenatal visit indicators using distributed-lag non-linear models (DLNM)."
        );
        c4.setEthicsAndRisksDisclosure(
                "Full institutional IRB approval obtained; participants receive immediate clinic heat-exhaustion guidance, hydrated ORS packs, and transparent Bangla consent forms. Only ward-level aggregated climate summaries are ever shared publicly; clinical records remain strictly inside encrypted hospital systems."
        );
        c4.setPreliminaryFindings(null);
        c4.setDataRepoUrl(null);
        c4.setNdaRequiredForDeepDetails(false);
        disclosureService.applyDisclosureScore(c4);
        c4 = campaignRepository.save(c4);
        seedPledge(c4, backer3, new BigDecimal("5200.00"), FundingType.LAB_SPONSORSHIP, "Phase 1: Sensor Calibration", false, "Vital urban climate data for South Asian cities.");
        seedPledge(c4, backer4, new BigDecimal("1950.00"), FundingType.MICRO_GRANT, null, false, null);

        // 5. 65% STRUCTURED (Levels 1 + 2a + 2b + 3a)
        FundingCampaign c5 = new FundingCampaign();
        c5.setTitle("Differentially Private Edge Diagnostics for Rural Clinics");
        c5.setTagline("On-device federated triage models running offline on $90 Android tablets with formal privacy budgets.");
        c5.setField("Machine Learning");
        c5.setInstitution("North South University");
        c5.setLab("Privacy & Distributed AI Group");
        c5.setResearcher(nazneen);
        c5.setLinkedProject(findProject(projects, "federated", 4));
        c5.setGoalAmountUsd(new BigDecimal("14000.00"));
        c5.setDeadline(LocalDate.now().plusDays(62));
        c5.setImageUrl("https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80");
        c5.setPublicSummary(
                "Rural primary clinics lack reliable broadband and cannot upload sensitive patient records to third-party cloud servers. We are building an ultra-compact quantized diagnostic assistant that trains collaboratively across clinic tablets using secure aggregation and Rényi differential privacy, enabling decision support with zero raw patient data leaving the clinic."
        );
        c5.setBudgetBreakdownJson("""
                [
                  {"category":"Reference Android Testbed Tablets","amountUsd":4200,"rationale":"30 low-cost Android devices simulating heterogeneous rural clinic compute constraints."},
                  {"category":"Federated Benchmark Server & CI","amountUsd":3600,"rationale":"Simulation cluster for communication-bandwidth and privacy-budget sweeps."},
                  {"category":"Graduate Research Support","amountUsd":6200,"rationale":"Two MSc thesis researchers building the open PyTorch/ExecuTorch compression pipeline."}
                ]
                """);
        c5.setMilestonesJson("""
                [
                  {"phase":"Phase 1","title":"Quantized Edge Architecture","targetAmountUsd":6000,"deliverable":"Sub-15 MB model running <120 ms inference on budget ARM CPUs.","completed":false},
                  {"phase":"Phase 2","title":"DP-FedAvg Privacy Accounting Suite","targetAmountUsd":14000,"deliverable":"Formal (epsilon, delta) utility curves across intermittent 3G networks.","completed":false}
                ]
                """);
        c5.setMethodologyDisclosure(
                "Evaluates adaptive gradient clipping with per-client Rényi DP accounting (target epsilon <= 3.0) under non-IID Dirichlet clinic partitions and 40% packet drop simulation. Models are distilled into INT4 ExecuTorch binaries benchmarked for battery and thermal drift."
        );
        c5.setEthicsAndRisksDisclosure(null);
        c5.setPreliminaryFindings(null);
        c5.setDataRepoUrl(null);
        c5.setNdaRequiredForDeepDetails(false);
        disclosureService.applyDisclosureScore(c5);
        c5 = campaignRepository.save(c5);
        seedPledge(c5, backer2, new BigDecimal("14000.00"), FundingType.LAB_SPONSORSHIP, "Full Pilot Grant", false, "Fully backing the edge testbed — please add an ethics & clinical safety disclosure before hospital trials!");

        // 6. 50% STRUCTURED (Levels 1 + 2a + 2b — early-stage proposal)
        FundingCampaign c6 = new FundingCampaign();
        c6.setTitle("Coastal Salinity-Tolerant Rice Phenotyping Micro-Grant");
        c6.setTagline("Open multispectral drone imagery and root-ion screening for smallholder paddy varieties in Satkhira.");
        c6.setField("Agricultural Sciences");
        c6.setInstitution("Khulna Agricultural Research Consortium");
        c6.setLab("Delta Crop Resilience Lab");
        c6.setResearcher(kamrul);
        c6.setLinkedProject(null);
        c6.setGoalAmountUsd(new BigDecimal("9500.00"));
        c6.setDeadline(LocalDate.now().plusDays(28));
        c6.setImageUrl("https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80");
        c6.setPublicSummary(
                "Rising tidal salinity in coastal southwestern Bangladesh is shrinking viable rice acreage each dry season. This seed micro-grant funds multispectral imaging and soil electrical-conductivity mapping across 12 participatory farmer plots in Satkhira to identify high-performing heritage salt-tolerant cultivars before full grant submission."
        );
        c6.setBudgetBreakdownJson("""
                [
                  {"category":"Soil EC Meters & Lab Assays","amountUsd":3800,"rationale":"Handheld salinity probes and Na+/K+ leaf tissue spectroscopy."},
                  {"category":"Farmer Plot Participation Stipends","amountUsd":3200,"rationale":"Compensation for 12 smallholder partner plots across Boro season."},
                  {"category":"Multispectral Drone Rental","amountUsd":2500,"rationale":"Four scheduled flights at seedling, tillering, flowering, and maturity."}
                ]
                """);
        c6.setMilestonesJson("""
                [
                  {"phase":"Phase 1","title":"Baseline Salinity Grid & Planting","targetAmountUsd":4500,"deliverable":"Georeferenced soil EC map across all 12 coastal plots.","completed":false},
                  {"phase":"Phase 2","title":"Harvest Yield & Open Phenotype Table","targetAmountUsd":9500,"deliverable":"Open CSV of cultivar survival, Na+/K+ ratio, and grain yield.","completed":false}
                ]
                """);
        c6.setMethodologyDisclosure(null);
        c6.setEthicsAndRisksDisclosure(null);
        c6.setPreliminaryFindings(null);
        c6.setDataRepoUrl(null);
        c6.setNdaRequiredForDeepDetails(false);
        disclosureService.applyDisclosureScore(c6);
        c6 = campaignRepository.save(c6);
        seedPledge(c6, backer1, new BigDecimal("1250.00"), FundingType.MICRO_GRANT, "Phase 1: Baseline Salinity Grid", false, "Excited to see methodology & preliminary drone maps as the season starts.");

        log.info("FundingDataSeeder seeded 6 disclosure-driven research funding campaigns.");
        ensureDemoFunderPortfolio();
    }

    private void backfillNdaDisclosureTiers() {
        List<FundingCampaign> all = campaignRepository.findAll();
        int updated = 0;
        for (FundingCampaign c : all) {
            if (c.isNdaRequiredForDeepDetails() && c.getDisclosureTier() == DisclosureTier.OPEN_SCIENCE) {
                disclosureService.applyDisclosureScore(c);
                campaignRepository.save(c);
                updated++;
            }
        }
        if (updated > 0) {
            log.info("FundingDataSeeder aligned {} NDA-gated campaign(s) to DisclosureTier.VERIFIED.", updated);
        }
    }

    private void ensureDemoFunderPortfolio() {
        Optional<User> funderOpt = userRepository.findByEmail(DemoFunderSeeder.DEMO_FUNDER_EMAIL);
        if (funderOpt.isEmpty()) {
            return;
        }
        User funder = funderOpt.get();
        List<FundingPledge> existingPledges = pledgeRepository.findByFunderIdOrderByCreatedAtDesc(funder.getId());
        if (!existingPledges.isEmpty()) {
            return;
        }
        List<FundingCampaign> campaigns = campaignRepository.findAll().stream()
                .sorted(Comparator.comparing(FundingCampaign::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        if (campaigns.isEmpty()) {
            return;
        }

        FundingCampaign c1 = findCampaign(campaigns, "jamuna", 0);
        FundingCampaign c2 = findCampaign(campaigns, "arsenic", 1);
        FundingCampaign c3 = findCampaign(campaigns, "bangla", 2);
        FundingCampaign c4 = findCampaign(campaigns, "urban", 3);
        FundingCampaign c6 = findCampaign(campaigns, "salinity", 5);

        if (c1 != null) {
            seedPledge(c1, funder, new BigDecimal("4500.00"), FundingType.MILESTONE_TRANCHE,
                    "Phase 1: Bench Calibration", false,
                    "Backing open ultrasonic telemetry and CC-BY-4.0 ensemble flood forecasting.");
        }
        if (c2 != null) {
            seedPledge(c2, funder, new BigDecimal("8500.00"), FundingType.MILESTONE_TRANCHE,
                    "Phase 1: Accelerated Column Breakthrough Validation", false,
                    "Reviewed NDA sintering dossier and ICP-MS curves; strong humanitarian transfer plan.");
            if (!ndaAccessRepository.existsByCampaignIdAndUserId(c2.getId(), funder.getId())) {
                FundingNdaAccess access = new FundingNdaAccess();
                access.setCampaign(c2);
                access.setUser(funder);
                access.setAcceptedAt(Instant.now().minus(5, ChronoUnit.DAYS));
                ndaAccessRepository.save(access);
            }
        }
        if (c3 != null) {
            seedPledge(c3, funder, new BigDecimal("2500.00"), FundingType.MICRO_GRANT,
                    "Phase 1: Annotation Schema & Pilot 3k Batch", false,
                    "Supporting fair-wage double annotation for open Bangla academic NLP.");
        }
        bookmarkCampaignIfMissing(funder, c4);
        bookmarkCampaignIfMissing(funder, c6);
        log.info("Seeded demo funder portfolio (3 grants, 1 NDA access, 2 shortlisted proposals) for {}.",
                funder.getEmail());
    }

    private void bookmarkCampaignIfMissing(User user, FundingCampaign campaign) {
        if (campaign == null || campaign.getId() == null) {
            return;
        }
        if (!savedItemRepository.existsByUserAndItemTypeAndItemId(user, SavedItemType.FUNDING_CAMPAIGN, campaign.getId())) {
            SavedItem item = new SavedItem();
            item.setUser(user);
            item.setItemType(SavedItemType.FUNDING_CAMPAIGN);
            item.setItemId(campaign.getId());
            savedItemRepository.save(item);
        }
    }

    private FundingCampaign findCampaign(List<FundingCampaign> campaigns, String keyword, int fallbackIndex) {
        String kw = keyword.toLowerCase(Locale.ROOT);
        return campaigns.stream()
                .filter(c -> c.getTitle() != null && c.getTitle().toLowerCase(Locale.ROOT).contains(kw))
                .findFirst()
                .orElseGet(() -> fallbackIndex < campaigns.size() ? campaigns.get(fallbackIndex) : null);
    }

    private void seedPledge(
            FundingCampaign campaign,
            User funder,
            BigDecimal amount,
            FundingType type,
            String milestone,
            boolean anonymous,
            String note
    ) {
        FundingPledge pledge = new FundingPledge();
        pledge.setCampaign(campaign);
        pledge.setFunder(funder);
        pledge.setAmountUsd(amount);
        pledge.setFundingType(type);
        pledge.setMilestoneLabel(milestone);
        pledge.setAnonymous(anonymous);
        pledge.setNote(note);
        pledgeRepository.save(pledge);

        BigDecimal nextRaised = campaign.getRaisedAmountUsd().add(amount);
        campaign.setRaisedAmountUsd(nextRaised);
        campaign.setBackersCount(campaign.getBackersCount() + 1);
        if (nextRaised.compareTo(campaign.getGoalAmountUsd()) >= 0) {
            campaign.setStatus(FundingCampaignStatus.FUNDED);
        }
        campaignRepository.save(campaign);
    }

    private void seedLabUpdate(
            FundingCampaign campaign,
            User author,
            String title,
            String whatWeDid,
            String findings,
            String spendSummary,
            String nextMilestone
    ) {
        FundingLabUpdate update = new FundingLabUpdate();
        update.setCampaign(campaign);
        update.setAuthor(author);
        update.setTitle(title);
        update.setWhatWeDid(whatWeDid);
        update.setFindings(findings);
        update.setSpendSummary(spendSummary);
        update.setNextMilestone(nextMilestone);
        labUpdateRepository.save(update);
    }

    private User findByEmailOrFallback(List<User> allUsers, String email, List<User> preferredGroup, int index) {
        return allUsers.stream()
                .filter(u -> email.equalsIgnoreCase(u.getEmail()))
                .findFirst()
                .orElseGet(() -> {
                    if (!preferredGroup.isEmpty()) {
                        return preferredGroup.get(index % preferredGroup.size());
                    }
                    return allUsers.get(index % allUsers.size());
                });
    }

    private ResearchProject findProject(List<ResearchProject> projects, String keyword, int fallbackIndex) {
        if (projects.isEmpty()) {
            return null;
        }
        String kw = keyword.toLowerCase(Locale.ROOT);
        return projects.stream()
                .filter(p -> p.getTitle() != null && p.getTitle().toLowerCase(Locale.ROOT).contains(kw))
                .findFirst()
                .orElseGet(() -> fallbackIndex < projects.size() ? projects.get(fallbackIndex) : null);
    }
}

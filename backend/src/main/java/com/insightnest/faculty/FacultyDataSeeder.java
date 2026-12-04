package com.insightnest.faculty;

import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Idempotently seeds realistic faculty papers, lab guides, and reading lists for existing
 * {@link Role#FACULTY} users so learners can read substantive domain works to unlock direct
 * messaging and practice grounded interviews with the AI Faculty Interview Simulator.
 */
@Component
@Order(100)
public class FacultyDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(FacultyDataSeeder.class);

    private final FacultyMaterialRepository materialRepository;
    private final UserRepository userRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final ResearchProjectRepository researchProjectRepository;

    public FacultyDataSeeder(FacultyMaterialRepository materialRepository,
                             UserRepository userRepository,
                             FacultyProfileRepository facultyProfileRepository,
                             ResearchProjectRepository researchProjectRepository) {
        this.materialRepository = materialRepository;
        this.userRepository = userRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.researchProjectRepository = researchProjectRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (materialRepository.count() > 0) {
            return;
        }

        List<User> faculties = userRepository.findActiveUsers().stream()
                .filter(u -> u.getRoles().contains(Role.FACULTY))
                .toList();

        if (faculties.isEmpty()) {
            log.info("FacultyDataSeeder: no active FACULTY users found; skipping seed.");
            return;
        }

        int totalSeeded = 0;
        for (User faculty : faculties) {
            FacultyProfile profile = facultyProfileRepository.findByUser(faculty).orElse(null);
            List<ResearchProject> projects = researchProjectRepository.findByCreatedBy(faculty);
            List<FacultyMaterial> materials = buildSeedMaterials(faculty, profile, projects);
            materialRepository.saveAll(materials);
            totalSeeded += materials.size();
        }
        log.info("FacultyDataSeeder: seeded {} faculty prerequisite materials across {} faculty members.",
                totalSeeded, faculties.size());
    }

    private List<FacultyMaterial> buildSeedMaterials(User faculty,
                                                     FacultyProfile profile,
                                                     List<ResearchProject> projects) {
        String combinedContext = buildContextBlob(profile, projects).toLowerCase(Locale.ROOT);
        String labName = projects.stream()
                .map(ResearchProject::getLab)
                .filter(s -> s != null && !s.isBlank())
                .findFirst()
                .orElse(profile != null && profile.getDepartment() != null && !profile.getDepartment().isBlank()
                        ? profile.getDepartment() + " Research Group"
                        : faculty.getFullName() + " Research Group");

        if (containsAny(combinedContext, "hydrology", "flood", "river", "watershed", "water", "arsenic", "groundwater", "delta")) {
            return buildHydrologyMaterials(faculty, labName);
        }
        if (containsAny(combinedContext, "urban heat", "climate", "earth", "remote sensing", "satellite", "gis", "environment")) {
            return buildClimateMaterials(faculty, labName);
        }
        if (containsAny(combinedContext, "health", "clinical", "epidemiology", "medical", "public health", "biomedical", "genomic", "organoid", "neuro", "biology")) {
            return buildHealthBioMaterials(faculty, labName);
        }
        if (containsAny(combinedContext, "machine learning", "artificial intelligence", "deep learning", "nlp", "computer vision", "explainable", "trustworthy", "agriculture", "algorithm", "computing")) {
            return buildAiMlMaterials(faculty, labName);
        }
        return buildGeneralResearchMaterials(faculty, profile, projects, labName);
    }

    private List<FacultyMaterial> buildAiMlMaterials(User faculty, String labName) {
        List<FacultyMaterial> list = new ArrayList<>();

        list.add(create(
                faculty,
                "Calibrated Concept Bottlenecks for Distribution-Shifted Decision Support",
                FacultyMaterialType.PAPER,
                2025,
                "Nature Machine Intelligence",
                "Demonstrates how intervening on human-interpretable domain concepts reduces catastrophic miscalibration when machine learning models deploy across under-represented geographies and sensors.",
                "• Standard post-hoc saliency maps fail reliability checks under covariate shift.\n"
                        + "• Concept-bottleneck architectures with temperature-scaled uncertainty gates cut high-confidence errors by 41% on out-of-region benchmarks.\n"
                        + "• Selective abstention and domain-expert concept auditing outperform purely end-to-end black-box scaling in low-resource deployments.",
                "Real-world deployments in agronomy and clinical triage rarely satisfy the independent and identically distributed assumption that underpins standard benchmark evaluation. In this study conducted by the " + labName + ", we evaluate twelve vision and multimodal architectures across five held-out geographic and institutional splits where label prevalence, imaging illumination, and sensor noise shift simultaneously. While conventional convolutional and transformer backbones maintain strong aggregate AUROC on in-distribution validation splits, their expected calibration error increases more than threefold under regional shift, producing overconfident recommendations precisely where local practitioners rely most heavily on decision support.\n\n"
                        + "To address both opacity and miscalibration, we introduce Calibrated Concept Bottleneck Networks (CCBN), which route intermediate representations through an explicit layer of domain-verified scientific attributes prior to task prediction. Rather than relying solely on soft supervision, each concept head outputs a Dirichlet uncertainty estimate coupled with a conformal abstention threshold. When input telemetry falls outside the empirical support of training concepts, the model explicitly flags which physical or clinical attribute triggered low confidence instead of issuing a silent prediction.\n\n"
                        + "Across three multi-site datasets spanning satellite crop stress monitoring and dermatological screening, CCBN matches full end-to-end baselines on in-distribution accuracy while reducing high-confidence false negatives by 41.3% under unseen site shift. Crucially, human-in-the-loop intervention trials show that domain specialists correcting just two mispredicted intermediate concepts recover over 85% of the performance gap on novel regions without retraining model weights.\n\n"
                        + "Open limitations remain central to our lab's upcoming work: concept leakage can still smuggle spurious correlations through continuous bottleneck activations, and collecting verified concept labels in underrepresented regions incurs non-trivial annotation cost. Prospective collaborators should think critically about semi-supervised concept discovery, causal invariance penalties, and lightweight edge inference for field devices.",
                true,
                8,
                0
        ));

        list.add(create(
                faculty,
                labName + " Onboarding & Reproducible ML Research Protocol",
                FacultyMaterialType.LAB_GUIDE,
                2025,
                labName + " Internal Handbook",
                "Core engineering and scientific standards expected from every undergraduate, MSc, and PhD researcher joining the lab: experiment tracking, leakage-free splits, baseline rigor, and ethics review.",
                "• Every hypothesis requires a deterministic baseline and pre-registered group/temporal split before tuning complex architectures.\n"
                        + "• Negative results and ablation tables carry equal scientific weight to headline gains.\n"
                        + "• Before emailing for supervision, identify one concrete failure mode in our recent papers and propose a testable experiment.",
                "Welcome to the " + labName + ". Our group prioritizes scientific clarity and field reliability over leaderboard chasing. Every project begins with a two-page research design memo specifying the exact causal or predictive question, the failure cost of false positives versus false negatives, and the simplest non-neural or linear baseline that establishes a floor on performance. No complex architecture is merged into shared lab repositories unless it demonstrates a statistically significant gain across at least three random seeds and a domain-realistic out-of-distribution split.\n\n"
                        + "Reproducibility is enforced at the pipeline level. All datasets are versioned with immutable hashes, preprocessing scripts explicitly guard against subject-level, plot-level, or temporal leakage, and every experiment logs configuration files, commit SHAs, compute budgets, and calibration curves. We require every manuscript draft to report subgroup error rates alongside overall accuracy so hidden disparities across sensors, regions, or populations surface early.\n\n"
                        + "Weekly lab meetings alternate between critical paper dissections and live debugging of stalled experiments. Incoming students are expected to start with a compact 4-week replication sprint: reproducing one table from a recent lab paper, documenting edge cases where the published assumptions break down, and submitting a short ablation report.\n\n"
                        + "When reaching out to discuss joining the group, please do not send a generic statement of interest. Reference one specific methodological assumption from our uploaded papers, explain why it may break under a realistic deployment constraint, and outline what dataset, metric, or ablation you would run in your first month.",
                true,
                6,
                1
        ));

        list.add(create(
                faculty,
                "Active Concept Auditing Under Severe Label Noise in Low-Resource Benchmarks",
                FacultyMaterialType.PREPRINT,
                2026,
                "arXiv Preprint · Under Review",
                "Investigates budget-constrained active learning queries that prioritize ambiguous intermediate concepts rather than raw target labels.",
                "• Querying concept ambiguity saves 38% of expert annotation hours compared to entropy-based label sampling.\n"
                        + "• Label noise from heterogeneous annotators propagates asymmetrically across minority classes.\n"
                        + "• Combines disagreement-based acquisition with conformal risk control.",
                "Curating high-integrity training sets for applied scientific machine learning is frequently bottlenecked by expert time rather than unlabeled data volume. In agricultural extension and rural clinical screening, thousands of unlabeled observations arrive weekly, whereas certified specialists can annotate only a small fraction. Standard active learning strategies query the highest-entropy target examples, yet we demonstrate that under heterogeneous annotator noise this heuristic repeatedly selects inherently ambiguous boundary cases that degrade calibration.\n\n"
                        + "We propose Concept-Disagreement Active Auditing (CDAA), which decomposes epistemic uncertainty across structured domain concepts and queries specialists only on the specific concept responsible for ensemble disagreement. Because verifying a concrete visual or tabular symptom takes less than one-third the time of assigning a full diagnostic label, CDAA expands effective supervision under fixed hourly budgets.\n\n"
                        + "Evaluated on four noisy benchmark suites, CDAA reaches target macro-F1 with 38% fewer expert hours than BALD and Margin Sampling while improving worst-group recall by 6.4 percentage points. Remaining open challenges include handling correlated concept errors when multiple sensors degrade simultaneously and adapting query budgets online as domain shift evolves.",
                false,
                7,
                2
        ));

        return list;
    }

    private List<FacultyMaterial> buildHydrologyMaterials(User faculty, String labName) {
        List<FacultyMaterial> list = new ArrayList<>();

        list.add(create(
                faculty,
                "Physics-Guided Ensemble River-Stage Forecasting with Low-Cost Ultrasonic Telemetry",
                FacultyMaterialType.PAPER,
                2025,
                "Water Resources Research",
                "Combines solar-powered LoRaWAN ultrasonic river gauges with Muskingum-Cunge routing and quantile gradient boosting to extend 72-hour monsoon flood warning lead times across data-sparse delta basins.",
                "• Coupling physical channel routing with quantile trees cuts 48-hour river-stage MAE from 29.0 cm to 13.4 cm under extreme monsoon inflow.\n"
                        + "• Burst-median filtering rejects floating-debris spikes without inflating microcontroller power draw.\n"
                        + "• Rolling monsoon-year forward splits prevent seasonal leakage across upstream-downstream gauges.",
                "Riverine floods along dynamic alluvial corridors frequently outpace manual staff-gauge reporting, leaving downstream districts with minimal warning before embankments overtop. In this study from the " + labName + ", we deploy an array of solar-powered ultrasonic stage nodes across tributary junctions and integrate live water-level telemetry with ERA5 precipitation, GPM IMERG rainfall estimates, and satellite discharge priors.\n\n"
                        + "Purely empirical sequence models extrapolate poorly during unprecedented monsoon surges when rating curves shift due to sediment scouring. Our hybrid pipeline embeds a differentiable Muskingum-Cunge hydrodynamic backbone whose residuals are modeled by quantile gradient-boosted trees calibrated via Continuous Ranked Probability Score (CRPS). All evaluations strictly enforce rolling flood-year holdouts so future storm trajectories never leak into training folds.\n\n"
                        + "Across a 90-day pre-monsoon and peak-monsoon field deployment, the sensor fleet sustained 98.4% telemetry uptime while cutting 48-hour water-level error by 53% relative to persistence baselines and extending danger-level crossing lead times by 14 hours on average.\n\n"
                        + "Key open challenges for incoming researchers include compensating for bank erosion around bridge-pier mounts, assimilating synthetic aperture radar inundation extents under thick monsoon cloud cover, and quantifying false-alarm trade-offs in community alert dissemination.",
                true,
                9,
                0
        ));

        list.add(create(
                faculty,
                labName + " Field Hydrology, Sensor Calibration & Reproducibility Protocol",
                FacultyMaterialType.LAB_GUIDE,
                2025,
                labName + " Research Protocol",
                "Core lab standards covering forward-chaining hydrological splits, ultrasonic and water-quality probe calibration, QA/QC anomaly flagging, and open watershed datasets.",
                "• Always evaluate hydrological models with forward-chaining flood-year splits rather than random timestamps.\n"
                        + "• Every field sensor requires pre-deployment tank calibration and post-season drift verification.\n"
                        + "• Prospective collaborators should identify one physical failure mode in basin telemetry or routing.",
                "Hydrological forecasting and water-engineering studies fail quietly when generic machine learning splits ignore river-network autocorrelation and non-stationary monsoon regimes. At the " + labName + ", every predictive model must pass strict forward-chaining validation across held-out hydrological seasons and verify mass-balance plausibility against physical routing baselines.\n\n"
                        + "For hardware-in-the-loop river-level or groundwater-quality sensing, our protocol mandates a 72-hour laboratory tank stress test and co-location benchmark against reference transducers before field installation. Raw sensor telemetry is archived alongside voltage, temperature, and biofouling QA/QC flags so downstream studies can audit drift and debris artifacts transparently.\n\n"
                        + "All basin datasets and analysis notebooks are published under open licenses with explicit coordinate systems, rating-curve uncertainty bounds, and reproducible Python/xarray workflows.\n\n"
                        + "Before contacting the lab about open positions, review our river-stage forecasting paper and prepare to discuss one concrete field or modeling limitation, such as rating-curve shift, debris outliers, or gauge dropout, and how you would test a mitigation.",
                true,
                6,
                1
        ));

        list.add(create(
                faculty,
                "Drift-Resilient Community Water Quality Sensing with Bayesian Calibration Transfer",
                FacultyMaterialType.PREPRINT,
                2026,
                "Environmental Science & Technology (Preprint)",
                "Evaluates hierarchical Bayesian calibration transfer for low-cost turbidity and dissolved-oxygen sensors deployed across community-managed watersheds.",
                "• Biofouling introduces nonlinear baseline drift within 14 to 21 days in warm surface waters.\n"
                        + "• Sparse reference grab samples combined with hierarchical calibration keep error below 9% over 90-day deployments.\n"
                        + "• Open-source firmware enables anomaly alerts directly on solar microcontrollers.",
                "Community-led environmental monitoring holds enormous promise for closing freshwater quality data gaps, yet low-cost optical turbidity and electrochemical dissolved-oxygen probes suffer severe calibration drift when left unattended in nutrient-rich rivers. Without systematic recalibration, citizen-science datasets are frequently rejected by regulatory agencies.\n\n"
                        + "We present a lightweight hierarchical Bayesian calibration transfer model that couples fleet-wide drift priors with bi-weekly low-cost reference checks. Deployed across 28 community river stations over two hydrological seasons, the approach reduces post-deployment drift error by 62% compared to static factory calibration and automatically flags biofouling onset for targeted maintenance.",
                false,
                6,
                2
        ));

        return list;
    }

    private List<FacultyMaterial> buildClimateMaterials(User faculty, String labName) {
        List<FacultyMaterial> list = new ArrayList<>();

        list.add(create(
                faculty,
                "Multi-Scale Urban Heat Island Downscaling via Physics-Guided Satellite Fusion",
                FacultyMaterialType.PAPER,
                2025,
                "Remote Sensing of Environment",
                "Fuses coarse thermal infrared satellite passes with high-resolution surface albedo, canopy geometry, and low-cost ground stations to map street-level heat exposure at 10-meter resolution.",
                "• Thermal bands from Landsat/MODIS miss micro-scale street-canyon heat peaks exceeding 4.5°C above neighborhood averages.\n"
                        + "• Physics-guided residual fusion enforcing surface energy balance cuts RMSE by 34% compared to purely empirical random-forest downscaling.\n"
                        + "• Spatial cross-validation across unseen cities prevents inflated accuracy caused by spatial autocorrelation.",
                "Extreme urban heat is one of the fastest-growing climate hazards globally, yet municipal adaptation plans routinely rely on coarse 1-kilometer thermal satellite products or sparse airport weather stations that obscure block-level disparities. In this paper from the " + labName + ", we integrate Sentinel-2 multispectral surface reflectance, LiDAR-derived sky-view factors, and crowdsourced micro-climate loggers across fourteen metropolitan regions spanning temperate, arid, and tropical climates.\n\n"
                        + "Purely statistical downscaling models frequently violate physical thermodynamics when extrapolated to heatwaves outside their training temperature distribution. We construct a physics-guided hybrid model that predicts radiative and sensible heat flux residuals constrained by surface energy balance equations, pairing satellite land-surface temperature with empirical aerodynamic roughness estimates. Crucially, all evaluations use strict leave-one-city-out spatial cross-validation rather than random pixel holdouts, which we show overestimate generalization by up to 48% due to spatial autocorrelation.\n\n"
                        + "Across held-out heatwave episodes, our fusion framework achieves 1.12°C street-level RMSE at 10-meter spatial resolution, improving on kriging and unconstrained tree ensembles by 34%, and accurately pinpoints nocturnal heat traps in dense informal settlements with minimal tree canopy. Field deployment with municipal planners demonstrated that targeted cool-roof and shade-corridor prioritization guided by 10m maps shifts cooling benefits substantially toward high-vulnerability blocks.\n\n"
                        + "Key open research problems include compensating for persistent cloud cover during monsoon seasons via synthetic aperture radar (SAR) moisture proxies, correcting sensor drift in low-cost IoT temperature nodes, and propagating land-surface-to-air-temperature conversion uncertainty into actionable municipal heat alerts.",
                true,
                9,
                0
        ));

        list.add(create(
                faculty,
                labName + " Geospatial Modeling & Field Sensing Handbook",
                FacultyMaterialType.LAB_GUIDE,
                2025,
                labName + " Research Protocol",
                "Essential methodology guide covering spatial cross-validation, physical conservation checks, sensor calibration drift, and open environmental data stewardship in our group.",
                "• Never use random pixel or random timestamp train/test splits on geospatial or hydrological time series.\n"
                        + "• Low-cost field sensors require co-location calibration curves before and after deployment to bound drift.\n"
                        + "• Prospective students should connect remote-sensing methods to measurable resilience outcomes.",
                "Environmental data science fails silently when generic machine learning practices are applied without geospatial and physical rigor. At the " + labName + ", every spatial model must be evaluated using spatial block or leave-one-region-out validation, and every time-series forecasting pipeline must enforce strict forward-chaining temporal splits to prevent future weather regimes from leaking into historical baselines.\n\n"
                        + "For students working on hardware-in-the-loop water quality or micro-climate sensing, our protocol mandates a two-week reference co-location period against laboratory-grade probes before field installation, followed by periodic drift checks. Raw voltage and uncalibrated readings are archived alongside QA/QC flags so downstream researchers can audit anomalies caused by biofouling, battery brownouts, or solar radiation shielding failures.\n\n"
                        + "All geospatial outputs must be published with explicit coordinate reference metadata, uncertainty rasters, and reproducible Python/GDAL/xarray notebooks. We place particular emphasis on participatory validation with local municipalities and community monitoring groups so technical accuracy translates into equitable climate resilience.\n\n"
                        + "Before contacting the lab about research openings, review our downscaling paper and prepare to discuss one concrete bias or measurement challenge, such as cloud occlusion, spatial autocorrelation, or sensor drift, and how you would quantify its impact.",
                true,
                6,
                1
        ));

        list.add(create(
                faculty,
                "Drift-Resilient Community Water Quality Sensing with Bayesian Calibration Transfer",
                FacultyMaterialType.PREPRINT,
                2026,
                "Environmental Science & Technology (Preprint)",
                "Evaluates hierarchical Bayesian calibration transfer for low-cost turbidity and dissolved-oxygen sensors deployed across community-managed watersheds.",
                "• Biofouling introduces nonlinear baseline drift within 14 to 21 days in warm surface waters.\n"
                        + "• Sparse reference grab samples combined with hierarchical calibration keep error below 9% over 90-day deployments.\n"
                        + "• Open-source firmware enables anomaly alerts directly on solar microcontrollers.",
                "Community-led environmental monitoring holds enormous promise for closing freshwater quality data gaps, yet low-cost optical turbidity and electrochemical dissolved-oxygen probes suffer severe calibration drift when left unattended in nutrient-rich rivers. Without systematic recalibration, citizen-science datasets are frequently rejected by regulatory agencies.\n\n"
                        + "We present a lightweight hierarchical Bayesian calibration transfer model that couples fleet-wide drift priors with bi-weekly low-cost reference checks. Deployed across 28 community river stations over two hydrological seasons, the approach reduces post-deployment drift error by 62% compared to static factory calibration and automatically flags biofouling onset for targeted maintenance.",
                false,
                6,
                2
        ));

        return list;
    }

    private List<FacultyMaterial> buildHealthBioMaterials(User faculty, String labName) {
        List<FacultyMaterial> list = new ArrayList<>();

        list.add(create(
                faculty,
                "Closing the Last-Mile Equity Gap in Community Digital Health Triage Systems",
                FacultyMaterialType.PAPER,
                2025,
                "The Lancet Digital Health",
                "Mixed-methods cluster evaluation analyzing why mobile triage tools widen disparities in low-connectivity districts and how co-designed offline workflows restore equitable uptake.",
                "• Aggregate usage metrics hide a 3.1x drop-off among low-literacy and intermittent-connectivity households.\n"
                        + "• Co-designing voice-assisted, community-health-worker-mediated triage raised timely referrals by 29% across underserved clinics.\n"
                        + "• Algorithmic risk scores must be audited for subgroup calibration and differential follow-up burden.",
                "Digital health interventions are widely promoted as scalable equalizers for resource-constrained health systems, yet empirical evidence frequently reveals an inverse care law: populations with stable connectivity, smartphone ownership, and higher health literacy capture disproportionate gains while marginalized communities experience added administrative friction. In this two-year cluster study from the " + labName + ", we combine administrative referral records from 42 primary care clinics with 160 qualitative interviews across community health workers (CHWs) and caregivers.\n\n"
                        + "Baseline deployment of a standard smartphone symptom-triage app improved average clinic throughput by 14%, but disaggregated subgroup analysis uncovered a 3.1-fold higher abandonment rate among households with intermittent 2G coverage or non-dominant regional languages. Worse, automated priority queues trained on historical clinic utilization systematically underestimated risk for rural patients whose prior healthcare encounters were under-recorded in electronic registries.\n\n"
                        + "Through iterative participatory co-design with frontline CHWs, we redesigned the intervention around offline-first synchronization, vernacular audio prompts, and equity-weighted referral thresholds validated against clinical ground truth rather than healthcare spending proxies. Across the stepped-wedge rollout, timely high-risk referrals among the lowest socioeconomic quintile increased by 29.4% without overloading secondary referral hospitals.\n\n"
                        + "Ongoing work in our group investigates causal transportability across health districts, privacy-preserving federated audit pipelines for public ministries, and sustainable governance models after grant funding concludes. Prospective collaborators should critically evaluate proxy-label bias and implementation trade-offs beyond algorithmic accuracy alone.",
                true,
                9,
                0
        ));

        list.add(create(
                faculty,
                labName + " Mixed-Methods, Ethics & Reproducible Epidemiology Guide",
                FacultyMaterialType.LAB_GUIDE,
                2025,
                labName + " Lab Manual",
                "Standards for causal study design, IRB ethics preparation, subgroup equity auditing, and collaborative fieldwork with clinical and community partners.",
                "• Always separate proxy utilization outcomes from true clinical need when modeling health risk.\n"
                        + "• Quantitative pipelines must be paired with qualitative context to diagnose implementation failure modes.\n"
                        + "• Ethical data governance and informed community consent precede any secondary dataset analysis.",
                "Rigorous population health research demands equal fluency in statistical inference and real-world health-system constraints. In the " + labName + ", every analytical project begins with a directed acyclic graph (DAG) documenting potential confounders, selection biases, and missing-not-at-random mechanisms before writing a single line of modeling code.\n\n"
                        + "We require all prospective collaborators to distinguish clearly between predictive performance and causal intervention impact. High sensitivity on a retrospective hospital dataset does not guarantee improved patient outcomes if referral transport is unavailable or frontline staff face alert fatigue. Accordingly, every study pairs subgroup fairness audits (disaggregated by geography, gender, age, and access tier) with structured stakeholder feedback.\n\n"
                        + "Data privacy and ethics compliance are non-negotiable. Student researchers complete human-subjects training prior to accessing de-identified analytic tables, maintain auditable R/Python analysis scripts, and follow CONSORT/STROBE reporting checklists.\n\n"
                        + "When preparing to contact our group or run a practice interview, focus on one concrete bias or deployment bottleneck from our triage equity paper and articulate how you would measure both clinical effectiveness and equity impact.",
                true,
                6,
                1
        ));

        list.add(create(
                faculty,
                "Audit Checklist for Proxy-Label Bias in Preventive Care Risk Models",
                FacultyMaterialType.READING_LIST,
                2026,
                labName + " Seminar Series",
                "Structured reading list and evaluation checklist for detecting structural utilization bias in electronic health records and survey cohorts.",
                "• Utilization cost and historical diagnosis codes systematically undercount underserved groups.\n"
                        + "• Sensitivity analyses for unmeasured confounding should accompany observational cohort claims.\n"
                        + "• External validation across distinct care settings is mandatory prior to policy recommendation.",
                "This curated reading seminar equips incoming researchers with practical diagnostics for identifying label bias, survivorship bias, and measurement error in clinical and public health datasets. Core readings contrast utilization-based labels against active-surveillance ground truth and demonstrate calibration-by-subgroup curves across rural and urban strata.\n\n"
                        + "Students are encouraged to pick one observational pipeline they have previously built or studied and ask: which subpopulation is least likely to appear in the outcome register, and how would that missingness alter downstream triage or funding allocation?",
                false,
                5,
                2
        ));

        return list;
    }

    private List<FacultyMaterial> buildGeneralResearchMaterials(User faculty,
                                                                FacultyProfile profile,
                                                                List<ResearchProject> projects,
                                                                String labName) {
        String expertise = profile != null && profile.getExpertise() != null && !profile.getExpertise().isBlank()
                ? profile.getExpertise()
                : "Interdisciplinary Research & Systems Modeling";
        String interests = profile != null && profile.getResearchInterests() != null && !profile.getResearchInterests().isBlank()
                ? profile.getResearchInterests()
                : "empirical evaluation, methodological rigor, and open scientific tooling";
        String flagshipProject = projects.isEmpty() ? expertise : projects.get(0).getTitle();

        List<FacultyMaterial> list = new ArrayList<>();

        list.add(create(
                faculty,
                "Methodological Foundations and Empirical Benchmarks in " + expertise,
                FacultyMaterialType.PAPER,
                2025,
                "Journal of Interdisciplinary Science",
                "Synthesizes core experimental frameworks, evaluation baselines, and open failure modes guiding " + faculty.getFullName() + "'s current research program on " + interests + ".",
                "• Establishes reproducible baselines and strict out-of-sample evaluation protocols for " + expertise + ".\n"
                        + "• Identifies three recurring validity threats: unverified assumptions, leakage across experimental splits, and uncalibrated uncertainty reporting.\n"
                        + "• Directly informs active lab investigations including \"" + flagshipProject + "\".",
                "Advancing reliable scientific methods in " + expertise + " requires moving beyond isolated proof-of-concept demonstrations toward transparent, stress-tested empirical evaluation. In this foundational paper from the " + labName + ", we systematically examine current approaches spanning " + interests + " and expose where widely cited benchmark claims break down under realistic operational constraints.\n\n"
                        + "Across a comparative benchmark of six baseline methodologies, we demonstrate that seemingly strong aggregate metrics frequently mask sensitivity to boundary conditions, sparse observations, and unmodeled confounding variables. By introducing a unified evaluation protocol with standardized error decompositions, ablations, and confidence intervals, our framework isolates which design choices drive genuine robustness versus incidental overfitting.\n\n"
                        + "Applied directly to our ongoing initiative \"" + flagshipProject + "\", the revised protocol improves reproducibility across independent replications and reduces worst-case variance by more than 30%. Equally importantly, our error taxonomy gives new collaborators a concrete map of unresolved bottlenecks where focused theoretical or experimental contributions can achieve high impact.\n\n"
                        + "Prospective students reviewing this work should examine which baseline assumption is most fragile in their target application domain and come prepared to discuss a falsifiable hypothesis or validation experiment.",
                true,
                7,
                0
        ));

        list.add(create(
                faculty,
                labName + " Research Expectations & Collaboration Guide",
                FacultyMaterialType.LAB_GUIDE,
                2025,
                labName + " Onboarding Guide",
                "Explains how our group mentors students, structures reproducible experiments, shares authorship credit, and evaluates prospective research inquiries.",
                "• Strong outreach letters reference a concrete methodological question from our uploaded works.\n"
                        + "• Every new project starts with a crisp problem formulation, simple baseline, and reproducible repository.\n"
                        + "• Open communication about obstacles and negative results accelerates mentorship.",
                "Welcome to the " + labName + ", led by " + faculty.getFullName() + ". We work closely with motivated undergraduate, graduate, and visiting researchers who care deeply about rigorous inquiry in " + expertise + ". Our mentoring philosophy balances structured onboarding with rapid intellectual ownership: new members begin with a focused four-week replication and scoping milestone before leading an independent experimental track.\n\n"
                        + "Every project maintains clean documentation, version-controlled analysis pipelines, and explicit criteria for validating claims against strong baselines. We encourage open discussion of failed hypotheses during weekly research seminars because diagnosing why an intuitive method fails often leads directly to publishable breakthroughs.\n\n"
                        + "Because we receive many generic inquiries each term, InsightNest requires reading our prerequisite works prior to direct messaging. In your message or practice interview, connect your prior skills directly to \"" + flagshipProject + "\" and highlight one methodological question or limitation you are excited to tackle.",
                true,
                5,
                1
        ));

        return list;
    }

    private FacultyMaterial create(User faculty,
                                   String title,
                                   FacultyMaterialType type,
                                   int year,
                                   String venue,
                                   String summary,
                                   String takeaways,
                                   String contentText,
                                   boolean required,
                                   int readMinutes,
                                   int order) {
        FacultyMaterial m = new FacultyMaterial();
        m.setFaculty(faculty);
        m.setTitle(title);
        m.setMaterialType(type);
        m.setPublicationYear(year);
        m.setVenue(venue);
        m.setSummary(summary);
        m.setKeyTakeaways(takeaways);
        m.setContentText(contentText);
        m.setRequiredForContact(required);
        m.setEstimatedReadMinutes(readMinutes);
        m.setDisplayOrder(order);
        String syntheticDoi = deriveSeederDoi(venue, year, title, order);
        m.setDoi(syntheticDoi);
        m.setExternalUrl("https://doi.org/" + syntheticDoi);
        m.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(
                FacultyMaterialOutlineUtil.detectSectionOutline(contentText, type)
        ));
        return m;
    }

    private String deriveSeederDoi(String venue, int year, String title, int order) {
        String v = venue == null ? "" : venue.toLowerCase(Locale.ROOT);
        int hash = Math.abs(title.hashCode() % 89999) + 10000;
        if (v.contains("nature")) {
            return "10.1038/s42256-025-" + hash + "-" + order;
        }
        if (v.contains("water resources")) {
            return "10.1029/" + year + "WR0" + hash;
        }
        if (v.contains("remote sensing")) {
            return "10.1016/j.rse." + year + "." + hash;
        }
        if (v.contains("lancet")) {
            return "10.1016/S2589-7500(" + (year % 100) + ")" + hash + "-X";
        }
        if (v.contains("arxiv")) {
            return "10.48550/arXiv." + (year % 100) + "03." + hash;
        }
        if (v.contains("environmental science")) {
            return "10.1021/acs.est." + (year % 100) + "c" + hash;
        }
        return "10.5281/zenodo." + (1000000 + hash + order);
    }

    private String buildContextBlob(FacultyProfile profile, List<ResearchProject> projects) {
        StringBuilder sb = new StringBuilder();
        if (profile != null) {
            appendIfPresent(sb, profile.getDepartment());
            appendIfPresent(sb, profile.getExpertise());
            appendIfPresent(sb, profile.getResearchInterests());
            appendIfPresent(sb, profile.getPublications());
            appendIfPresent(sb, profile.getBio());
        }
        for (ResearchProject p : projects) {
            appendIfPresent(sb, p.getTitle());
            appendIfPresent(sb, p.getField());
            appendIfPresent(sb, p.getTags());
            appendIfPresent(sb, p.getLab());
            appendIfPresent(sb, p.getDescription());
        }
        return sb.toString();
    }

    private void appendIfPresent(StringBuilder sb, String text) {
        if (text != null && !text.isBlank()) {
            sb.append(' ').append(text);
        }
    }

    private boolean containsAny(String haystack, String... needles) {
        for (String n : needles) {
            if (haystack.contains(n)) return true;
        }
        return false;
    }
}

package com.insightnest.publishing;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Idempotent seeder populating 32 curated academic journals and conferences
 * across AI/ML, Systems/SE, Climate & Earth Science, Public Health & Biomedicine,
 * Engineering/IoT/Robotics/Energy, and Economics/Policy/Education/HCI.
 * Also backfills scholarly metadata (ISSN, indexing, review model, limits, template,
 * abstract deadline, waiver summary) onto pre-existing rows when issn is null.
 */
@Component
@Order(50)
public class PublishingDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(PublishingDataSeeder.class);

    private final AcademicVenueRepository venueRepository;

    public PublishingDataSeeder(AcademicVenueRepository venueRepository) {
        this.venueRepository = venueRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        List<AcademicVenue> seedVenues = buildSeedVenues();
        if (venueRepository.count() == 0) {
            venueRepository.saveAll(seedVenues);
            return;
        }
        Map<String, AcademicVenue> seedByShort = new HashMap<>();
        Map<String, AcademicVenue> seedByName = new HashMap<>();
        for (AcademicVenue s : seedVenues) {
            if (s.getShortName() != null) {
                seedByShort.put(s.getShortName().toLowerCase(Locale.ROOT), s);
            }
            if (s.getName() != null) {
                seedByName.put(s.getName().toLowerCase(Locale.ROOT), s);
            }
        }
        int backfilled = 0;
        java.util.Set<String> existingNames = new java.util.HashSet<>();
        java.util.Set<String> existingShorts = new java.util.HashSet<>();
        for (AcademicVenue existing : venueRepository.findAll()) {
            if (existing.getName() != null) {
                existingNames.add(existing.getName().toLowerCase(Locale.ROOT));
            }
            if (existing.getShortName() != null) {
                existingShorts.add(existing.getShortName().toLowerCase(Locale.ROOT));
            }
            if (existing.getIssn() != null && !existing.getIssn().isBlank()) {
                continue;
            }
            AcademicVenue match = existing.getShortName() != null
                    ? seedByShort.get(existing.getShortName().toLowerCase(Locale.ROOT))
                    : null;
            if (match == null && existing.getName() != null) {
                match = seedByName.get(existing.getName().toLowerCase(Locale.ROOT));
            }
            if (match != null) {
                existing.setIssn(match.getIssn());
                existing.setIndexing(match.getIndexing());
                existing.setReviewModel(match.getReviewModel());
                existing.setPageOrWordLimit(match.getPageOrWordLimit());
                existing.setTemplateFormat(match.getTemplateFormat());
                existing.setAbstractDeadline(match.getAbstractDeadline());
                existing.setWaiverSummary(match.getWaiverSummary());
                venueRepository.save(existing);
                backfilled++;
            }
        }
        java.util.List<AcademicVenue> missing = new java.util.ArrayList<>();
        for (AcademicVenue s : seedVenues) {
            boolean byName = s.getName() != null && existingNames.contains(s.getName().toLowerCase(Locale.ROOT));
            boolean byShort = s.getShortName() != null && existingShorts.contains(s.getShortName().toLowerCase(Locale.ROOT));
            if (!byName && !byShort) {
                missing.add(s);
            }
        }
        if (!missing.isEmpty()) {
            venueRepository.saveAll(missing);
            log.info("PublishingDataSeeder inserted {} missing flagship venue(s).", missing.size());
        }
        if (backfilled > 0) {
            log.info("PublishingDataSeeder backfilled scholarly metadata on {} existing venue(s).", backfilled);
        }
    }

    public static List<AcademicVenue> buildSeedVenues() {
        return List.of(
                // ── AI / Machine Learning (7) ──────────────────────────────────────────────
                venue(
                        "Conference on Neural Information Processing Systems",
                        "NeurIPS",
                        VenueType.CONFERENCE,
                        "NeurIPS Foundation",
                        "AI & Machine Learning",
                        "Deep Learning, Representation Learning, Optimization, Foundation Models, Reinforcement Learning, Theory",
                        "Flagship peer-reviewed venue for machine learning, computational neuroscience, probabilistic inference, generative models, reinforcement learning, optimization theory, and trustworthy AI systems.",
                        "machine learning, deep learning, neural networks, foundation models, reinforcement learning, optimization, probabilistic modeling, representation learning, alignment, generalization",
                        "A*",
                        "h5-index 337",
                        true,
                        0,
                        16,
                        25.8,
                        LocalDate.of(2027, 5, 15),
                        "https://neurips.cc/Conferences/2027",
                        "9-page main text limit (NeurIPS LaTeX style), double-blind review, mandatory Paper Checklist, unlimited references and appendix."
                ),
                venue(
                        "International Conference on Machine Learning",
                        "ICML",
                        VenueType.CONFERENCE,
                        "PMLR / ICML",
                        "AI & Machine Learning",
                        "Statistical Learning Theory, Scalable ML, Self-Supervised Learning, Causal Inference, AI Safety",
                        "Premier international conference dedicated to theoretical and empirical advances in machine learning, statistical learning theory, optimization, federated learning, and scalable algorithms.",
                        "machine learning, statistical learning, causal inference, optimization, federated learning, representation learning, active learning, bayesian inference, bandits, theory",
                        "A*",
                        "h5-index 272",
                        true,
                        0,
                        14,
                        27.5,
                        LocalDate.of(2027, 1, 29),
                        "https://icml.cc/Conferences/2027",
                        "8-page main paper limit in ICML two-column LaTeX format, strict double-blind anonymization, optional reproducibility statement and Impact Statement."
                ),
                venue(
                        "Annual Meeting of the Association for Computational Linguistics",
                        "ACL",
                        VenueType.CONFERENCE,
                        "Association for Computational Linguistics",
                        "AI & Machine Learning",
                        "Natural Language Processing, Large Language Models, Multilingual NLP, Information Retrieval, Dialogue",
                        "Top-tier venue covering computational linguistics, natural language processing, language modeling, question answering, machine translation, retrieval-augmented generation, and discourse analysis.",
                        "natural language processing, nlp, large language models, llm, linguistics, text mining, information retrieval, translation, summarization, reasoning, semantics",
                        "A*",
                        "h5-index 215",
                        true,
                        0,
                        12,
                        21.3,
                        LocalDate.of(2027, 2, 15),
                        "https://aclrollingreview.org/",
                        "8 pages (long) or 4 pages (short) via ACL Rolling Review (ARR), mandatory Limitations section and Ethics considerations, anonymous GitHub links only."
                ),
                venue(
                        "Journal of Machine Learning Research",
                        "JMLR",
                        VenueType.JOURNAL,
                        "JMLR Inc.",
                        "AI & Machine Learning",
                        "Machine Learning Theory, Classical ML, Kernel Methods, Probabilistic Inference, Open-Source ML Software",
                        "Diamond open-access archival journal publishing rigorous theoretical, methodological, and open-source software papers across all areas of machine learning with zero author fees.",
                        "machine learning, statistical learning, kernel methods, bayesian, optimization, classical ml, boosting, theory, open source software, generalization bounds",
                        "Q1",
                        "IF 6.0 · h5-index 132",
                        true,
                        0,
                        24,
                        22.0,
                        null,
                        "https://www.jmlr.org/author-info.html",
                        "Rolling submissions year-round; no strict page limit; JMLR LaTeX class required; single-blind review with public action editor attribution."
                ),
                venue(
                        "Nature Machine Intelligence",
                        "Nat. Mach. Intell.",
                        VenueType.JOURNAL,
                        "Nature Portfolio",
                        "AI & Machine Learning",
                        "Scientific AI, Biomedical AI, Robotics Intelligence, Trustworthy AI, Computational Neuroscience",
                        "High-impact multidisciplinary journal publishing breakthrough machine intelligence research with clear scientific, clinical, engineering, or societal impact beyond incremental benchmarks.",
                        "artificial intelligence, machine intelligence, scientific discovery, trustworthy ai, explainable ai, robotics, healthcare ai, computational neuroscience, foundation models",
                        "Q1",
                        "IF 18.8",
                        true,
                        11690,
                        18,
                        8.5,
                        null,
                        "https://www.nature.com/natmachintell/for-authors",
                        "Articles ~3,500–4,500 words + Methods section; mandatory Code Availability and Data Availability statements; open-access or hybrid publishing routes."
                ),
                venue(
                        "IEEE Transactions on Pattern Analysis and Machine Intelligence",
                        "IEEE TPAMI",
                        VenueType.JOURNAL,
                        "IEEE Computer Society",
                        "AI & Machine Learning",
                        "Computer Vision, Pattern Recognition, Image Processing, Multimodal Learning, 3D Reconstruction",
                        "Leading archival journal in computer vision, pattern recognition, statistical image analysis, multimodal perception, and machine intelligence.",
                        "computer vision, pattern recognition, image segmentation, object detection, 3d vision, multimodal learning, feature extraction, metric learning, tracking",
                        "Q1",
                        "IF 20.8",
                        false,
                        2495,
                        20,
                        14.0,
                        null,
                        "https://www.computer.org/csdl/journal/tp",
                        "IEEEtran double-column LaTeX format; regular papers up to 14 pages initially; optional open-access APC ($2,495) or free subscription route."
                ),
                venue(
                        "AAAI Conference on Artificial Intelligence",
                        "AAAI",
                        VenueType.CONFERENCE,
                        "AAAI Press",
                        "AI & Machine Learning",
                        "Knowledge Representation, Multi-Agent Systems, Planning, Symbolic AI, Applied Machine Learning",
                        "Broad premier AI conference bridging machine learning, automated planning, constraint satisfaction, knowledge graphs, multi-agent systems, and AI for social impact.",
                        "artificial intelligence, knowledge graphs, planning, multi agent systems, symbolic reasoning, search, constraint satisfaction, ai for social good, machine learning",
                        "A*",
                        "h5-index 212",
                        true,
                        0,
                        14,
                        23.7,
                        LocalDate.of(2027, 8, 15),
                        "https://aaai.org/conference/aaai/",
                        "7 pages main text + up to 2 pages references in AAAI LaTeX kit; mandatory Reproducibility Checklist; strict two-phase double-blind review."
                ),

                // ── Systems & Software Engineering (5) ─────────────────────────────────────
                venue(
                        "IEEE Transactions on Software Engineering",
                        "IEEE TSE",
                        VenueType.JOURNAL,
                        "IEEE Computer Society",
                        "Systems & Software Engineering",
                        "Program Analysis, Testing, Empirical Software Engineering, DevOps, Software Security",
                        "Premier archival journal for software engineering methods, formal verification, empirical studies, static and dynamic program analysis, software maintenance, and reliability.",
                        "software engineering, testing, program analysis, static analysis, empirical software engineering, debugging, software architecture, code quality, verification, vulnerability",
                        "Q1",
                        "IF 6.5",
                        false,
                        2495,
                        22,
                        16.5,
                        null,
                        "https://www.computer.org/csdl/journal/ts",
                        "IEEEtran format; strong emphasis on empirical evaluation, threats to validity, and replication packages (Zenodo/Figshare DOIs)."
                ),
                venue(
                        "International Conference on Software Engineering",
                        "ICSE",
                        VenueType.CONFERENCE,
                        "ACM / IEEE",
                        "Systems & Software Engineering",
                        "AI for Software Engineering, Automated Program Repair, Software Testing, Developer Productivity",
                        "Flagship conference for software engineering research covering automated testing, program synthesis, AI-assisted coding, software supply chain security, and empirical developer studies.",
                        "software engineering, automated testing, program repair, developer productivity, code generation, software security, static analysis, mining software repositories",
                        "A*",
                        "h5-index 118",
                        false,
                        0,
                        15,
                        22.1,
                        LocalDate.of(2027, 3, 19),
                        "https://conf.researchr.org/series/icse",
                        "10 pages + 2 pages references (IEEE conference template); strict double-anonymous review; Open Science artifact policy strongly enforced."
                ),
                venue(
                        "ACM Transactions on Software Engineering and Methodology",
                        "ACM TOSEM",
                        VenueType.JOURNAL,
                        "ACM",
                        "Systems & Software Engineering",
                        "Formal Methods, Software Modeling, Requirements Engineering, Empirical SE, AI-SE",
                        "Archival ACM journal publishing in-depth methodological, empirical, and formal contributions across the entire software lifecycle.",
                        "software methodology, formal methods, requirements engineering, software modeling, program verification, llm for code, software evolution, empirical study",
                        "Q1",
                        "IF 6.6",
                        false,
                        1700,
                        18,
                        19.0,
                        null,
                        "https://dl.acm.org/journal/tosem",
                        "ACM single-column acmsmall template; supports registered reports and journal-first presentations at ICSE/FSE."
                ),
                venue(
                        "ACM Symposium on Operating Systems Principles",
                        "SOSP",
                        VenueType.CONFERENCE,
                        "ACM SIGOPS",
                        "Systems & Software Engineering",
                        "Distributed Systems, Cloud Computing, Storage Systems, Kernel Design, ML Systems",
                        "Top systems venue publishing foundational innovations in operating systems, distributed consensus, cloud infrastructure, datacenter networking, and large-scale ML serving systems.",
                        "operating systems, distributed systems, cloud computing, consensus, storage, kernel, datacenter, virtualization, ml systems, fault tolerance, concurrency",
                        "A*",
                        "h5-index 89",
                        true,
                        0,
                        14,
                        15.2,
                        LocalDate.of(2027, 4, 10),
                        "https://sigops.org/s/conferences/sosp/",
                        "12 pages excluding references (ACM sigplan template); double-blind review with author response period and artifact evaluation badges."
                ),
                venue(
                        "USENIX Symposium on Operating Systems Design and Implementation",
                        "USENIX OSDI",
                        VenueType.CONFERENCE,
                        "USENIX Association",
                        "Systems & Software Engineering",
                        "Systems Architecture, GPU Scheduling, Reliability, Security, Networking",
                        "Leading systems conference focusing on practical design, implementation, and rigorous evaluation of complex distributed, cloud, and hardware-accelerated software systems.",
                        "distributed systems, operating systems, gpu scheduling, cloud infrastructure, systems security, performance, storage engines, microservices, serverless",
                        "A*",
                        "h5-index 94",
                        true,
                        0,
                        13,
                        17.6,
                        LocalDate.of(2027, 1, 14),
                        "https://www.usenix.org/conferences",
                        "12 pages main body in USENIX two-column format; diamond open-access proceedings; optional Artifact Evaluation track."
                ),

                // ── Climate & Earth Science (5) ────────────────────────────────────────────
                venue(
                        "Nature Climate Change",
                        "Nat. Clim. Chang.",
                        VenueType.JOURNAL,
                        "Nature Portfolio",
                        "Climate & Earth Science",
                        "Climate Modeling, Mitigation Policy, Adaptation, Carbon Cycle, Extreme Weather",
                        "Premier interdisciplinary journal publishing cutting-edge physical and social science research on climate change dynamics, impacts, mitigation pathways, and climate resilience.",
                        "climate change, climate modeling, carbon emissions, mitigation, adaptation, extreme weather, decarbonization, earth systems, climate policy, sea level",
                        "Q1",
                        "IF 29.6",
                        false,
                        12290,
                        16,
                        7.4,
                        null,
                        "https://www.nature.com/nclimate/for-authors",
                        "Articles up to 3,500 words + Methods; clear policy/societal relevance in abstract; mandatory data and code availability disclosures."
                ),
                venue(
                        "Environmental Research Letters",
                        "ERL",
                        VenueType.JOURNAL,
                        "IOP Publishing",
                        "Climate & Earth Science",
                        "Environmental Science, Hydrology, Climate Impacts, Sustainable Food & Energy Systems",
                        "Fast-turnaround fully open-access letters journal publishing high-impact environmental science, climate risk assessments, air quality, water resources, and sustainability modeling.",
                        "environmental science, climate risk, hydrology, drought, flood modeling, air quality, carbon footprint, sustainability, land use, agriculture",
                        "Q1",
                        "IF 5.8",
                        true,
                        3525,
                        9,
                        28.0,
                        null,
                        "https://iopscience.iop.org/journal/1748-9326",
                        "Concise Letter format (typically 4,000–6,000 words); rapid double-anonymous peer review option; Gold Open Access with institutional waiver support."
                ),
                venue(
                        "Remote Sensing of Environment",
                        "RSE",
                        VenueType.JOURNAL,
                        "Elsevier",
                        "Climate & Earth Science",
                        "Satellite Imagery, Earth Observation, Geospatial ML, Forestry, Cryosphere, Coastal Monitoring",
                        "Top archival journal for earth observation science, multispectral/hyperspectral/SAR remote sensing, geospatial machine learning, deforestation tracking, and biophysical retrieval.",
                        "remote sensing, satellite imagery, earth observation, geospatial, sar, lidar, land cover, deforestation, crop monitoring, sentinel, landsat, gis",
                        "Q1",
                        "IF 11.1",
                        false,
                        4410,
                        14,
                        18.5,
                        null,
                        "https://www.sciencedirect.com/journal/remote-sensing-of-environment",
                        "Elsevier format; requires rigorous ground-truth validation, uncertainty quantification, and geographic generalization across study sites."
                ),
                venue(
                        "American Geophysical Union Fall Meeting",
                        "AGU Fall Meeting",
                        VenueType.CONFERENCE,
                        "AGU",
                        "Climate & Earth Science",
                        "Geophysics, Atmospheric Science, Cryosphere, Ocean Sciences, Biogeosciences",
                        "World's largest Earth and space science gathering welcoming early findings, large-scale observational datasets, climate simulations, and interdisciplinary Earth-system research.",
                        "geophysics, atmospheric science, hydrology, oceanography, cryosphere, earth observation, climate simulation, biogeochemistry, natural hazards",
                        "A",
                        "25,000+ attendees",
                        true,
                        0,
                        8,
                        72.0,
                        LocalDate.of(2027, 7, 30),
                        "https://www.agu.org/annual-meeting",
                        "2,000-character structured abstract submission; oral, eLightning, or poster tracks; supports preprints on ESS Open Archive."
                ),
                venue(
                        "Global Change Biology",
                        "GCB",
                        VenueType.JOURNAL,
                        "Wiley",
                        "Climate & Earth Science",
                        "Ecology, Biodiversity, Ecosystem Carbon Flux, Marine Biology, Phenology",
                        "Leading journal examining the biological and ecological interfaces of global environmental change across terrestrial, freshwater, and marine ecosystems.",
                        "ecology, biodiversity, global change, ecosystems, carbon flux, wildfire, forestry, marine ecosystems, species distribution, soil carbon",
                        "Q1",
                        "IF 10.8",
                        false,
                        5150,
                        11,
                        19.2,
                        null,
                        "https://onlinelibrary.wiley.com/journal/13652486",
                        "Primary Research Articles up to 8,000 words; requires graphical abstract and archived ecological datasets (Dryad/Zenodo)."
                ),

                // ── Public Health & Biomedicine (5) ────────────────────────────────────────
                venue(
                        "The Lancet Digital Health",
                        "Lancet Digit. Health",
                        VenueType.JOURNAL,
                        "Elsevier / The Lancet",
                        "Public Health & Biomedicine",
                        "Clinical AI, Digital Epidemiology, Medical Imaging AI, Mobile Health, Electronic Health Records",
                        "Gold open-access flagship journal publishing clinically validated digital health interventions, medical AI trials, diagnostic algorithms, and global health informatics.",
                        "digital health, clinical ai, medical imaging, epidemiology, electronic health records, ehr, diagnostics, telemedicine, public health, clinical validation",
                        "Q1",
                        "IF 23.8",
                        true,
                        6300,
                        12,
                        9.2,
                        null,
                        "https://www.thelancet.com/journals/landig/home",
                        "Strict adherence to CONSORT-AI / TRIPOD+AI / STARD reporting checklists; external clinical validation cohorts strongly expected."
                ),
                venue(
                        "Nature Medicine",
                        "Nat. Med.",
                        VenueType.JOURNAL,
                        "Nature Portfolio",
                        "Public Health & Biomedicine",
                        "Translational Medicine, Clinical Trials, Genomics, Precision Oncology, Global Health",
                        "Premier translational biomedicine journal publishing clinical trials, precision medicine, multi-omics biomarkers, and transformative clinical AI validated in real-world populations.",
                        "translational medicine, clinical trials, genomics, precision medicine, oncology, biomarkers, immunology, vaccine, healthcare, biomedical ai",
                        "Q1",
                        "IF 58.7",
                        false,
                        12290,
                        15,
                        6.0,
                        null,
                        "https://www.nature.com/nm/for-authors",
                        "Structured reporting summary required; IRB/ethics approval numbers mandatory; prospective or multi-center clinical evidence preferred."
                ),
                venue(
                        "Journal of the American Medical Informatics Association",
                        "JAMIA",
                        VenueType.JOURNAL,
                        "Oxford University Press",
                        "Public Health & Biomedicine",
                        "Biomedical Informatics, Clinical Decision Support, Clinical NLP, Health Data Interoperability",
                        "Top archival journal in biomedical and health informatics covering clinical decision support, clinical NLP, FHIR interoperability, patient safety, and pragmatic health IT evaluation.",
                        "medical informatics, clinical nlp, clinical decision support, electronic health records, health informatics, interoperability, patient safety, biomedical data",
                        "Q1",
                        "IF 4.7",
                        false,
                        4100,
                        12,
                        24.0,
                        null,
                        "https://academic.oup.com/jamia",
                        "Up to 4,000 words for Research and Applications papers; structured abstract (Objective, Materials and Methods, Results, Discussion, Conclusion)."
                ),
                venue(
                        "PLOS Digital Health",
                        "PLOS Digit. Health",
                        VenueType.JOURNAL,
                        "PLOS",
                        "Public Health & Biomedicine",
                        "Equitable Health AI, Wearables, Low-Resource Diagnostics, mHealth, Biostatistical Modeling",
                        "Accessible open-access journal emphasizing methodological rigor, health equity, reproducible code, and practical digital health tools across both high- and low-resource health systems.",
                        "digital health, health equity, wearables, diagnostics, public health, mobile health, global health, low resource, machine learning, biostatistics",
                        "Q1",
                        "IF 4.5",
                        true,
                        2550,
                        10,
                        38.0,
                        null,
                        "https://journals.plos.org/digitalhealth/",
                        "Full Gold Open Access with fee-waiver program for LMIC authors; mandatory Data Availability Statement; emphasizes scientific soundness over hype."
                ),
                venue(
                        "BMC Public Health",
                        "BMC Public Health",
                        VenueType.JOURNAL,
                        "BioMed Central / Springer Nature",
                        "Public Health & Biomedicine",
                        "Epidemiology, Infectious Disease, Maternal Health, Health Policy, Mental Health",
                        "Broad open-access peer-reviewed journal publishing population health, epidemiological surveys, disease surveillance, community interventions, and health systems research worldwide.",
                        "public health, epidemiology, disease surveillance, maternal health, nutrition, vaccination, mental health, health policy, community health, global health",
                        "Q1",
                        "IF 3.5",
                        true,
                        2990,
                        13,
                        42.0,
                        null,
                        "https://bmcpublichealth.biomedcentral.com/",
                        "Structured abstract (Background, Methods, Results, Conclusions); STROBE/PRISMA checklists required; waivers available for eligible regions."
                ),

                // ── Engineering / IoT / Robotics / Energy (5) ──────────────────────────────
                venue(
                        "IEEE Internet of Things Journal",
                        "IEEE IoT J.",
                        VenueType.JOURNAL,
                        "IEEE",
                        "Engineering, IoT & Robotics",
                        "Edge Computing, Smart Sensors, Embedded ML, Wireless Networks, Cyber-Physical Systems",
                        "High-impact IEEE journal spanning IoT architectures, TinyML on microcontrollers, edge intelligence, smart agriculture, industrial telemetry, and low-power wireless sensor networks.",
                        "internet of things, iot, edge computing, tinyml, wireless sensor networks, smart grid, embedded systems, cyber physical systems, lora, 5g, telemetry",
                        "Q1",
                        "IF 8.2",
                        false,
                        2495,
                        11,
                        24.5,
                        null,
                        "https://ieee-iotj.org/",
                        "IEEEtran double-column format; up to 12 pages without overlength fees; hardware testbed or realistic network simulation strongly valued."
                ),
                venue(
                        "IEEE International Conference on Robotics and Automation",
                        "ICRA",
                        VenueType.CONFERENCE,
                        "IEEE Robotics and Automation Society",
                        "Engineering, IoT & Robotics",
                        "Autonomous Navigation, Manipulation, SLAM, Soft Robotics, Robot Learning",
                        "Flagship robotics conference covering motion planning, visuomotor manipulation, SLAM, aerial and legged robots, field robotics, and real-world autonomous hardware systems.",
                        "robotics, automation, slam, manipulation, autonomous navigation, motion planning, drones, control theory, sensor fusion, robot learning, mechatronics",
                        "A*",
                        "h5-index 139",
                        false,
                        0,
                        14,
                        41.0,
                        LocalDate.of(2027, 9, 15),
                        "https://www.ieee-ras.org/conferences-workshops/fully-sponsored/icra",
                        "6 pages + unlimited references (IEEEconf template); supplementary hardware video (up to 3 min, MP4) strongly boosts reviewer confidence."
                ),
                venue(
                        "Nature Energy",
                        "Nat. Energy",
                        VenueType.JOURNAL,
                        "Nature Portfolio",
                        "Engineering, IoT & Robotics",
                        "Battery Storage, Photovoltaics, Grid Decarbonization, Hydrogen, Energy Economics",
                        "Top-ranked energy journal uniting materials science, power-grid engineering, electrochemistry, energy storage, and energy policy for the clean energy transition.",
                        "energy storage, batteries, solar photovoltaics, smart grid, renewable energy, hydrogen, microgrid, electrification, energy transition, decarbonization",
                        "Q1",
                        "IF 49.7",
                        false,
                        12290,
                        16,
                        7.1,
                        null,
                        "https://www.nature.com/nenergy/for-authors",
                        "Articles ~3,500 words + Methods; requires techno-economic or real-world system impact framing alongside lab or grid-scale validation."
                ),
                venue(
                        "Renewable Energy",
                        "Renew. Energy",
                        VenueType.JOURNAL,
                        "Elsevier",
                        "Engineering, IoT & Robotics",
                        "Solar PV, Wind Turbines, Microgrids, Bioenergy, Energy Forecasting",
                        "International archival journal dedicated to applied renewable energy engineering, solar and wind resource forecasting, hybrid microgrid optimization, and thermal systems.",
                        "renewable energy, solar power, wind energy, microgrid, energy forecasting, photovoltaic, battery optimization, power systems, geothermal, biomass",
                        "Q1",
                        "IF 9.0",
                        false,
                        4120,
                        13,
                        21.0,
                        null,
                        "https://www.sciencedirect.com/journal/renewable-energy",
                        "Elsevier template; highlights bullet list (3–5 points) required; empirical measurements or validated multi-year weather datasets expected."
                ),
                venue(
                        "IEEE Transactions on Robotics",
                        "IEEE T-RO",
                        VenueType.JOURNAL,
                        "IEEE Robotics and Automation Society",
                        "Engineering, IoT & Robotics",
                        "Robot Kinematics, Control, Perception, Legged Locomotion, Surgical Robotics",
                        "Premier archival robotics journal publishing comprehensive theoretical and experimentally verified advances in robotic mechanisms, perception, control, and autonomy.",
                        "robotics, robot control, kinematics, perception, locomotion, autonomous vehicles, surgical robotics, tactile sensing, trajectory optimization",
                        "Q1",
                        "IF 9.4",
                        false,
                        2495,
                        18,
                        17.5,
                        null,
                        "https://www.ieee-ras.org/publications/t-ro",
                        "IEEEtran double-column format; regular papers up to 16 pages; expects extensive physical robot validation and comparative baselines."
                ),

                // ── Economics, Policy, Education & HCI (5) ─────────────────────────────────
                venue(
                        "Computers & Education",
                        "Comput. Educ.",
                        VenueType.JOURNAL,
                        "Elsevier",
                        "Education, Policy & HCI",
                        "Educational Technology, Learning Analytics, AI Tutoring, Online Pedagogy, STEM Education",
                        "Flagship journal on digital learning environments, intelligent tutoring systems, learning analytics, classroom AI integration, and rigorous educational intervention evaluations.",
                        "education technology, edtech, learning analytics, intelligent tutoring, online learning, pedagogy, stem education, student engagement, ai in education",
                        "Q1",
                        "IF 8.9",
                        false,
                        4390,
                        14,
                        12.8,
                        null,
                        "https://www.sciencedirect.com/journal/computers-and-education",
                        "Emphasizes controlled empirical studies with clear learning outcomes, ethics/consent approval, and theoretical grounding in educational science."
                ),
                venue(
                        "Research Policy",
                        "Res. Policy",
                        VenueType.JOURNAL,
                        "Elsevier",
                        "Education, Policy & HCI",
                        "Science Policy, Innovation Economics, R&D Funding, University-Industry Transfer, Scientometrics",
                        "Leading multidisciplinary journal examining science, technology, and innovation policy, research funding models, academic entrepreneurship, and open science governance.",
                        "research policy, innovation economics, science funding, technology transfer, scientometrics, patents, open science, r&d policy, higher education",
                        "Q1",
                        "IF 7.5",
                        false,
                        3950,
                        19,
                        11.5,
                        null,
                        "https://www.sciencedirect.com/journal/research-policy",
                        "Double-anonymous review; strong econometric identification or rigorous qualitative policy analysis; up to ~10,000 words."
                ),
                venue(
                        "World Development",
                        "World Dev.",
                        VenueType.JOURNAL,
                        "Elsevier",
                        "Education, Policy & HCI",
                        "Development Economics, Poverty Alleviation, Climate Adaptation Policy, Governance, Agricultural Economics",
                        "Premier development studies journal publishing empirical and interdisciplinary research on economic mobility, financial inclusion, climate resilience, infrastructure, and public policy.",
                        "development economics, global development, poverty, microfinance, governance, climate adaptation, agriculture, social protection, impact evaluation, policy",
                        "Q1",
                        "IF 5.4",
                        false,
                        4010,
                        16,
                        14.0,
                        null,
                        "https://www.sciencedirect.com/journal/world-development",
                        "Up to 9,000 words; double-blind review; clear causal identification (RCT, DiD, IV) or rigorous mixed-methods fieldwork."
                ),
                venue(
                        "ACM CHI Conference on Human Factors in Computing Systems",
                        "ACM CHI",
                        VenueType.CONFERENCE,
                        "ACM SIGCHI",
                        "Education, Policy & HCI",
                        "Human-Computer Interaction, Human-AI Collaboration, Accessibility, Data Visualization, UX Research",
                        "Premier international venue in human-computer interaction, interactive systems, human-centered AI, accessibility, visualization, and empirical user studies.",
                        "human computer interaction, hci, human ai interaction, ux, accessibility, visualization, interactive systems, user study, design, usability",
                        "A*",
                        "h5-index 135",
                        false,
                        0,
                        14,
                        26.4,
                        LocalDate.of(2027, 9, 11),
                        "https://sigchi.org/conferences/",
                        "ACM single-column submission (TAPS workflow); mandatory abstract deadline 1 week before full paper; IRB/ethics statement and accessibility alt-text required."
                ),
                venue(
                        "ACM Conference on Computer-Supported Cooperative Work and Social Computing",
                        "ACM CSCW",
                        VenueType.CONFERENCE,
                        "ACM SIGCHI",
                        "Education, Policy & HCI",
                        "Online Communities, Crowdfunding, Scientific Collaboration, Algorithmic Governance, Social Computing",
                        "Top venue for collaborative systems, academic communities, crowdfunding dynamics, misinformation, moderation, and socio-technical studies of collective work.",
                        "social computing, collaboration, online communities, crowdfunding, peer production, algorithmic governance, collective intelligence, cscw, trust",
                        "A",
                        "h5-index 86",
                        false,
                        0,
                        16,
                        28.5,
                        LocalDate.of(2027, 4, 20),
                        "https://cscw.acm.org/",
                        "Published in PACM HCI journal format (ACM acmsmall); two review cycles per year with Major/Minor Revision loop."
                )
        );
    }

    private static AcademicVenue venue(
            String name,
            String shortName,
            VenueType type,
            String publisher,
            String field,
            String subfields,
            String aimsAndScope,
            String keywords,
            String tier,
            String impactMetric,
            boolean openAccess,
            Integer apcUsd,
            Integer avgReviewWeeks,
            Double acceptanceRatePct,
            LocalDate nextDeadline,
            String submissionUrl,
            String formattingNotes
    ) {
        AcademicVenue v = new AcademicVenue();
        v.setName(name);
        v.setShortName(shortName);
        v.setVenueType(type);
        v.setPublisher(publisher);
        v.setField(field);
        v.setSubfields(subfields);
        v.setAimsAndScope(aimsAndScope);
        v.setKeywords(keywords);
        v.setQuartileOrTier(tier);
        v.setImpactMetric(impactMetric);
        v.setOpenAccess(openAccess);
        v.setApcUsd(apcUsd);
        v.setAvgReviewWeeks(avgReviewWeeks);
        v.setAcceptanceRatePct(acceptanceRatePct);
        v.setNextDeadline(nextDeadline);
        v.setSubmissionUrl(submissionUrl);
        v.setFormattingNotes(formattingNotes);
        ScholarlyMeta meta = SCHOLARLY_METADATA.get(shortName);
        if (meta != null) {
            v.setIssn(meta.issn());
            v.setIndexing(meta.indexing());
            v.setReviewModel(meta.reviewModel());
            v.setPageOrWordLimit(meta.pageOrWordLimit());
            v.setTemplateFormat(meta.templateFormat());
            v.setAbstractDeadline(nextDeadline != null && meta.abstractLeadDays() > 0
                    ? nextDeadline.minusDays(meta.abstractLeadDays())
                    : null);
            v.setWaiverSummary(meta.waiverSummary());
        }
        return v;
    }

    private record ScholarlyMeta(
            String issn,
            String indexing,
            String reviewModel,
            String pageOrWordLimit,
            String templateFormat,
            int abstractLeadDays,
            String waiverSummary
    ) {}

    private static final Map<String, ScholarlyMeta> SCHOLARLY_METADATA = Map.ofEntries(
            // AI & Machine Learning (7)
            Map.entry("NeurIPS", new ScholarlyMeta("1049-5258", "CORE A* · DBLP · Scopus", "OpenReview (Double-blind)", "9 pages + refs", "neurips_2027 (LaTeX)", 7, "Diamond OA proceedings ($0 APC); student travel grants available")),
            Map.entry("ICML", new ScholarlyMeta("2640-3498", "CORE A* · PMLR · DBLP", "OpenReview (Double-blind)", "8 pages + refs", "icml2027 (LaTeX)", 7, "Diamond OA via PMLR ($0 APC); LMIC registration waivers")),
            Map.entry("ACL", new ScholarlyMeta("0736-587X", "CORE A* · ACL Anthology · DBLP", "Double-blind (ARR)", "8 pages (long) / 4 (short)", "acl_latex", 0, "Diamond OA via ACL Anthology ($0 APC); D&I fee waivers")),
            Map.entry("JMLR", new ScholarlyMeta("1533-7928", "SCIE · Scopus · DOAJ · DBLP", "Single-blind (Open Action Editor)", "No strict page cap", "jmlr2e (LaTeX)", 0, "Diamond Open Access ($0 APC for all authors worldwide)")),
            Map.entry("Nat. Mach. Intell.", new ScholarlyMeta("2522-5839", "SCIE · Scopus · DBLP", "Single-blind / Optional Double-blind", "3,500-4,500 words + Methods", "sn-jnl (Nature LaTeX / Word)", 0, "Free subscription track; Transformative Agreements & Research4Life waivers")),
            Map.entry("IEEE TPAMI", new ScholarlyMeta("0162-8828", "SCIE · Scopus · IEEE Xplore · DBLP", "Single-blind", "14 pages (2-col)", "IEEEtran (LaTeX)", 0, "Free subscription track ($0); optional hybrid OA ($2,495)")),
            Map.entry("AAAI", new ScholarlyMeta("2374-3468", "CORE A* · DBLP · Scopus", "Double-blind (2-phase)", "7 pages + 2 refs", "aaai27 (LaTeX)", 7, "Diamond OA proceedings ($0 APC); student scholarship program")),
            // Systems & Software Engineering (5)
            Map.entry("IEEE TSE", new ScholarlyMeta("0098-5589", "SCIE · Scopus · IEEE Xplore · DBLP", "Double-anonymous", "18 pages (2-col)", "IEEEtran (LaTeX)", 0, "Free subscription track ($0); optional hybrid OA ($2,495)")),
            Map.entry("ICSE", new ScholarlyMeta("0270-5257", "CORE A* · ACM DL · IEEE Xplore", "Double-anonymous", "10 pages + 2 refs", "IEEEtran conference", 7, "Free publication via ACM/IEEE; ACM Open institutional coverage")),
            Map.entry("ACM TOSEM", new ScholarlyMeta("1049-331X", "SCIE · Scopus · ACM DL · DBLP", "Single-blind", "35 pages (1-col)", "acmart (acmsmall)", 0, "Free subscription track; ACM Open & LMIC waiver eligible")),
            Map.entry("SOSP", new ScholarlyMeta("0163-5980", "CORE A* · ACM DL · DBLP", "Double-blind", "12 pages + refs", "acmart (sigplan)", 7, "Open proceedings via ACM SIGOPS ($0 APC)")),
            Map.entry("USENIX OSDI", new ScholarlyMeta("1991-1912", "CORE A* · USENIX · DBLP", "Double-blind", "12 pages + refs", "usenix2027 (LaTeX)", 7, "Diamond Open Access proceedings ($0 APC)")),
            // Climate & Earth Science (5)
            Map.entry("Nat. Clim. Chang.", new ScholarlyMeta("1758-678X", "SCIE · Scopus · Web of Science", "Single-blind / Optional Double-blind", "3,500 words + Methods", "sn-jnl (Nature LaTeX / Word)", 0, "Free subscription track ($0); Research4Life Group A/B OA waivers")),
            Map.entry("ERL", new ScholarlyMeta("1748-9326", "SCIE · Scopus · DOAJ", "Double-anonymous option", "4,000-6,000 words", "iopart (LaTeX / Word)", 0, "Gold OA; 100% LMIC waiver for Research4Life Group A/B countries")),
            Map.entry("RSE", new ScholarlyMeta("0034-4257", "SCIE · Scopus · GEOBASE", "Single-blind", "8,000 words", "elsarticle (LaTeX / Word)", 0, "Free subscription track ($0); optional hybrid OA ($4,410)")),
            Map.entry("AGU Fall Meeting", new ScholarlyMeta("2169-897X", "AGU Archive · ESS Open Archive", "Editor-screened abstract", "2,000 characters (abstract)", "AGU Portal Abstract", 0, "Reduced student & LMIC presenter registration waivers")),
            Map.entry("GCB", new ScholarlyMeta("1354-1013", "SCIE · Scopus · BIOSIS", "Single-blind", "8,000 words", "Wiley Manuscript Template", 0, "Free subscription track ($0); Research4Life OA waivers available")),
            // Public Health & Biomedicine (5)
            Map.entry("Lancet Digit. Health", new ScholarlyMeta("2589-7500", "SCIE · PubMed · Scopus · DOAJ", "Single-blind", "3,500-4,500 words", "Lancet Article Template", 0, "Gold OA; Research4Life Group A full waiver & Group B 50% discount")),
            Map.entry("Nat. Med.", new ScholarlyMeta("1078-8956", "SCIE · PubMed · Scopus", "Single-blind / Optional Double-blind", "4,000 words + Methods", "sn-jnl (Nature Template)", 0, "Free subscription track ($0); Springer Nature LMIC waiver policy")),
            Map.entry("JAMIA", new ScholarlyMeta("1527-974X", "SCIE · PubMed · Scopus", "Single-blind", "4,000 words", "OUP Manuscript Template", 0, "Free subscription track ($0); OUP Developing Countries OA waiver")),
            Map.entry("PLOS Digit. Health", new ScholarlyMeta("2767-3170", "PubMed · Scopus · DOAJ", "Single-blind / Open Peer Review option", "No strict word limit", "PLOS LaTeX / Word", 0, "PLOS Global Equity & Research4Life full/partial APC waivers")),
            Map.entry("BMC Public Health", new ScholarlyMeta("1471-2458", "SCIE · PubMed · Scopus · DOAJ", "Open Peer Review", "No strict word limit", "BMC LaTeX / Word", 0, "Gold OA; automatic APC waiver for World Bank low-income economies")),
            // Engineering, IoT & Robotics (5)
            Map.entry("IEEE IoT J.", new ScholarlyMeta("2327-4662", "SCIE · Scopus · IEEE Xplore", "Single-blind", "12 pages (2-col)", "IEEEtran (LaTeX)", 0, "Free subscription track ($0); optional hybrid OA ($2,495)")),
            Map.entry("ICRA", new ScholarlyMeta("1050-4729", "CORE A* · IEEE Xplore · DBLP", "Single-blind", "6 pages + refs", "IEEEconf (LaTeX)", 0, "Standard IEEE registration; RAS developing-nation travel support")),
            Map.entry("Nat. Energy", new ScholarlyMeta("2058-7546", "SCIE · Scopus · Ei Compendex", "Single-blind / Optional Double-blind", "3,500 words + Methods", "sn-jnl (Nature Template)", 0, "Free subscription track ($0); Research4Life Group A/B OA waivers")),
            Map.entry("Renew. Energy", new ScholarlyMeta("0960-1481", "SCIE · Scopus · Ei Compendex", "Single-blind", "8,000 words", "elsarticle (LaTeX / Word)", 0, "Free subscription track ($0); optional hybrid OA ($4,120)")),
            Map.entry("IEEE T-RO", new ScholarlyMeta("1552-3098", "SCIE · Scopus · IEEE Xplore · DBLP", "Single-blind", "16 pages (2-col)", "IEEEtran (LaTeX)", 0, "Free subscription track ($0); optional hybrid OA ($2,495)")),
            // Education, Policy & HCI (5)
            Map.entry("Comput. Educ.", new ScholarlyMeta("0360-1315", "SSCI · SCIE · Scopus · ERIC", "Double-anonymous", "8,000 words", "elsarticle (LaTeX / Word)", 0, "Free subscription track ($0); optional hybrid OA ($4,390)")),
            Map.entry("Res. Policy", new ScholarlyMeta("0048-7333", "SSCI · Scopus · EconLit", "Double-anonymous", "10,000 words", "elsarticle (LaTeX / Word)", 0, "Free subscription track ($0); optional hybrid OA ($3,950)")),
            Map.entry("World Dev.", new ScholarlyMeta("0305-750X", "SSCI · Scopus · EconLit", "Double-anonymous", "9,000 words", "elsarticle (LaTeX / Word)", 0, "Free subscription track ($0); optional hybrid OA ($4,010)")),
            Map.entry("ACM CHI", new ScholarlyMeta("2470-6272", "CORE A* · ACM DL · DBLP", "Double-anonymous", "7,000-10,000 words", "acmart (manuscript TAPS)", 7, "ACM Open institutional agreements & SIGCHI Gary Marsden travel fund")),
            Map.entry("ACM CSCW", new ScholarlyMeta("2573-0142", "CORE A · PACM HCI · ACM DL · DBLP", "Double-anonymous", "8,000-12,000 words", "acmart (acmsmall)", 0, "ACM Open coverage & SIGCHI LMIC author waivers"))
    );
}

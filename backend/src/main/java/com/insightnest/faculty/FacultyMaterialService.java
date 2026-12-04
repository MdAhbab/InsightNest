package com.insightnest.faculty;

import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.config.SecurityUrlAndFileValidator;
import com.insightnest.config.StorageProperties;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.dto.CreateFacultyMaterialRequest;
import com.insightnest.faculty.dto.FacultyDirectoryItemResponse;
import com.insightnest.faculty.dto.FacultyHubResponse;
import com.insightnest.faculty.dto.FacultyMaterialResponse;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.UpdateFacultyMaterialRequest;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.profile.dto.FacultyProfileResponse;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.research.dto.ResearchProjectResponse;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class FacultyMaterialService {

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("pdf", "doc", "docx", "ppt", "pptx", "txt", "md");
    private static final long MAX_FILE_SIZE_BYTES = 20L * 1024 * 1024;

    private final FacultyMaterialRepository materialRepository;
    private final FacultyMaterialReadRepository readRepository;
    private final FacultyGateService gateService;
    private final UserRepository userRepository;
    private final UserService userService;
    private final FacultyProfileRepository facultyProfileRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final StorageProperties storageProperties;
    private final GeminiChatModel geminiChatModel;
    private final ApplicationEventPublisher eventPublisher;
    private final UserProfileRepository userProfileRepository;

    public FacultyMaterialService(FacultyMaterialRepository materialRepository,
                                  FacultyMaterialReadRepository readRepository,
                                  FacultyGateService gateService,
                                  UserRepository userRepository,
                                  UserService userService,
                                  FacultyProfileRepository facultyProfileRepository,
                                  ResearchProjectRepository researchProjectRepository,
                                  StorageProperties storageProperties,
                                  GeminiChatModel geminiChatModel,
                                  ApplicationEventPublisher eventPublisher) {
        this(materialRepository, readRepository, gateService, userRepository, userService,
                facultyProfileRepository, researchProjectRepository, storageProperties,
                geminiChatModel, eventPublisher, null);
    }

    @Autowired
    public FacultyMaterialService(FacultyMaterialRepository materialRepository,
                                  FacultyMaterialReadRepository readRepository,
                                  FacultyGateService gateService,
                                  UserRepository userRepository,
                                  UserService userService,
                                  FacultyProfileRepository facultyProfileRepository,
                                  ResearchProjectRepository researchProjectRepository,
                                  StorageProperties storageProperties,
                                  GeminiChatModel geminiChatModel,
                                  ApplicationEventPublisher eventPublisher,
                                  UserProfileRepository userProfileRepository) {
        this.materialRepository = materialRepository;
        this.readRepository = readRepository;
        this.gateService = gateService;
        this.userRepository = userRepository;
        this.userService = userService;
        this.facultyProfileRepository = facultyProfileRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.storageProperties = storageProperties;
        this.geminiChatModel = geminiChatModel;
        this.eventPublisher = eventPublisher;
        this.userProfileRepository = userProfileRepository;
    }

    @Transactional(readOnly = true)
    public List<FacultyDirectoryItemResponse> listDirectory(String query) {
        List<User> faculties = userRepository.findActiveUsers().stream()
                .filter(u -> u.getRoles().contains(Role.FACULTY))
                .sorted(Comparator.comparing(User::getFullName, String.CASE_INSENSITIVE_ORDER))
                .toList();

        if (faculties.isEmpty()) {
            return List.of();
        }

        Map<Long, List<FacultyMaterial>> materialsByFaculty = new HashMap<>();
        for (FacultyMaterial m : materialRepository.findByFacultyInOrderByDisplayOrderAscCreatedAtAsc(faculties)) {
            if (m.getFaculty() != null) {
                materialsByFaculty.computeIfAbsent(m.getFaculty().getId(), k -> new ArrayList<>()).add(m);
            }
        }

        Optional<User> currentUser = userService.findCurrentUser();
        Set<Long> myReadMaterialIds = currentUser
                .map(user -> readRepository.findByReader(user).stream()
                        .filter(FacultyMaterialRead::isReviewVerified)
                        .map(r -> r.getMaterial().getId())
                        .collect(Collectors.toSet()))
                .orElse(Set.of());

        String normalizedQuery = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        List<FacultyDirectoryItemResponse> items = new ArrayList<>();
        boolean viewerExempt = currentUser.isPresent() && gateService.isExemptFromGate(currentUser.get());

        Map<Long, UserProfile> userProfilesById = new HashMap<>();
        if (userProfileRepository != null) {
            List<Long> facultyIds = faculties.stream().map(User::getId).toList();
            for (UserProfile up : userProfileRepository.findByUserIdIn(facultyIds)) {
                if (up.getUser() != null && up.getUser().getId() != null) {
                    userProfilesById.put(up.getUser().getId(), up);
                }
            }
        }

        for (User faculty : faculties) {
            FacultyProfile profile = facultyProfileRepository.findByUser(faculty).orElse(null);
            UserProfile userProfile = userProfilesById.get(faculty.getId());
            List<ResearchProject> activeProjects = researchProjectRepository.findByCreatedBy(faculty).stream()
                    .filter(p -> p.getStatus() != ResearchProjectStatus.ARCHIVED)
                    .toList();
            List<FacultyMaterial> materials = materialsByFaculty.getOrDefault(faculty.getId(), List.of());

            String institution = deriveInstitution(activeProjects);
            if ((institution == null || institution.isBlank()) && userProfile != null && userProfile.getInstitution() != null) {
                institution = userProfile.getInstitution();
            }
            List<String> labs = deriveLabs(activeProjects);

            if (!normalizedQuery.isEmpty() && !matchesQuery(normalizedQuery, faculty, profile, institution, labs, activeProjects, materials)) {
                continue;
            }

            List<FacultyMaterial> requiredMaterials = materials.stream()
                    .filter(FacultyMaterial::isRequiredForContact)
                    .toList();
            int requiredCount = requiredMaterials.size();
            int readRequiredCount = currentUser.isPresent()
                    ? (int) requiredMaterials.stream().filter(m -> myReadMaterialIds.contains(m.getId())).count()
                    : 0;
            boolean dmUnlocked = requiredCount == 0 || viewerExempt || (currentUser.isPresent() && readRequiredCount >= requiredCount);

            items.add(new FacultyDirectoryItemResponse(
                    faculty.getId(),
                    faculty.getFullName(),
                    institution,
                    labs,
                    FacultyProfileResponse.from(profile),
                    activeProjects.stream().map(ResearchProjectResponse::from).toList(),
                    materials.size(),
                    requiredCount,
                    readRequiredCount,
                    dmUnlocked,
                    currentUser.isPresent(),
                    ScholarlyProfileDto.from(userProfile)
            ));
        }

        return items;
    }

    @Transactional(readOnly = true)
    public FacultyHubResponse getFacultyHub(Long facultyId) {
        User faculty = gateService.resolveActiveFaculty(facultyId);
        FacultyProfile profile = facultyProfileRepository.findByUser(faculty).orElse(null);
        UserProfile userProfile = userProfileRepository != null
                ? userProfileRepository.findByUser(faculty).orElse(null)
                : null;
        List<ResearchProject> activeProjects = researchProjectRepository.findByCreatedBy(faculty).stream()
                .filter(p -> p.getStatus() != ResearchProjectStatus.ARCHIVED)
                .toList();
        List<FacultyMaterial> materials = materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(faculty);

        Optional<User> currentUser = userService.findCurrentUser();
        Map<Long, FacultyMaterialRead> readByMaterialId = currentUser
                .map(user -> readRepository.findByReaderAndMaterialFaculty(user, faculty).stream()
                        .collect(Collectors.toMap(r -> r.getMaterial().getId(), r -> r, (a, b) -> a)))
                .orElse(Map.of());

        boolean canViewPrivateContent = currentUser.isPresent()
                && ((currentUser.get().getRoles() != null && currentUser.get().getRoles().contains(Role.ADMIN))
                || (faculty.getId() != null && faculty.getId().equals(currentUser.get().getId())));
        boolean redactContent = !canViewPrivateContent;

        List<FacultyMaterialResponse> materialResponses = materials.stream()
                .map(m -> FacultyMaterialResponse.from(
                        m,
                        readByMaterialId.get(m.getId()),
                        readRepository.countByMaterial(m),
                        redactContent
                ))
                .toList();

        GateStatusResponse gateStatus = gateService.checkGate(currentUser.orElse(null), faculty);
        String institution = deriveInstitution(activeProjects);
        if ((institution == null || institution.isBlank()) && userProfile != null && userProfile.getInstitution() != null) {
            institution = userProfile.getInstitution();
        }

        return new FacultyHubResponse(
                faculty.getId(),
                faculty.getFullName(),
                institution,
                deriveLabs(activeProjects),
                FacultyProfileResponse.from(profile),
                activeProjects.stream().map(ResearchProjectResponse::from).toList(),
                materialResponses,
                gateStatus,
                geminiChatModel.isConfigured(),
                ScholarlyProfileDto.from(userProfile)
        );
    }

    @Transactional(readOnly = true)
    public List<FacultyMaterialResponse> listMyMaterials() {
        User me = userService.getCurrentUser();
        return materialRepository.findByFacultyOrderByDisplayOrderAscCreatedAtAsc(me).stream()
                .map(m -> FacultyMaterialResponse.from(m, null, readRepository.countByMaterial(m), false))
                .toList();
    }

    @Transactional
    public FacultyMaterialResponse updateMaterial(Long id, UpdateFacultyMaterialRequest request) {
        User me = userService.getCurrentUser();
        FacultyMaterial material = materialRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty material not found"));
        boolean isOwner = material.getFaculty() != null && material.getFaculty().getId().equals(me.getId());
        boolean isAdmin = me.getRoles().contains(Role.ADMIN);
        if (!isOwner && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only update your own uploaded materials");
        }
        if (request != null) {
            if (request.getTitle() != null && !request.getTitle().isBlank()) {
                material.setTitle(request.getTitle().trim());
            }
            if (request.getMaterialType() != null) {
                material.setMaterialType(request.getMaterialType());
            }
            if (request.getPublicationYear() != null) {
                material.setPublicationYear(request.getPublicationYear());
            }
            if (request.getVenue() != null) {
                material.setVenue(trimToNull(request.getVenue()));
            }
            if (request.getSummary() != null && !request.getSummary().isBlank()) {
                material.setSummary(request.getSummary().trim());
            }
            if (request.getKeyTakeaways() != null) {
                material.setKeyTakeaways(trimToNull(request.getKeyTakeaways()));
            }
            if (request.getContentText() != null && !request.getContentText().isBlank()) {
                material.setContentText(request.getContentText().trim());
            }
            if (request.getExternalUrl() != null) {
                material.setExternalUrl(SecurityUrlAndFileValidator.sanitizeExternalUrl(
                        request.getExternalUrl(), "externalUrl"));
            }
            if (request.getDoi() != null) {
                String normalizedDoi = FacultyMaterialOutlineUtil.normalizeDoi(request.getDoi(), material.getExternalUrl());
                material.setDoi(normalizedDoi != null ? normalizedDoi : trimToNull(request.getDoi()));
            } else if (material.getDoi() == null && material.getExternalUrl() != null) {
                material.setDoi(FacultyMaterialOutlineUtil.normalizeDoi(null, material.getExternalUrl()));
            }
            if (request.getSectionOutline() != null) {
                material.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(request.getSectionOutline()));
            }
            if (request.getRequiredForContact() != null) {
                material.setRequiredForContact(request.getRequiredForContact());
            }
            if (request.getEstimatedReadMinutes() != null) {
                material.setEstimatedReadMinutes(request.getEstimatedReadMinutes());
            }
            if (request.getDisplayOrder() != null) {
                material.setDisplayOrder(request.getDisplayOrder());
            }
        }
        FacultyMaterial saved = materialRepository.save(material);
        eventPublisher.publishEvent(new AuditEvent(
                me,
                "FACULTY_MATERIAL_UPDATED",
                "FacultyMaterial",
                saved.getId(),
                saved.getTitle()
        ));
        return FacultyMaterialResponse.from(saved, null, readRepository.countByMaterial(saved), false);
    }

    @Transactional
    public FacultyMaterialResponse createMaterial(CreateFacultyMaterialRequest request) {
        User me = userService.getCurrentUser();

        FacultyMaterial material = new FacultyMaterial();
        material.setFaculty(me);
        material.setTitle(request.getTitle().trim());
        FacultyMaterialType resolvedType = request.getMaterialType() != null
                ? request.getMaterialType()
                : FacultyMaterialType.PAPER;
        material.setMaterialType(resolvedType);
        material.setPublicationYear(request.getPublicationYear());
        material.setVenue(trimToNull(request.getVenue()));
        material.setSummary(request.getSummary().trim());
        material.setKeyTakeaways(trimToNull(request.getKeyTakeaways()));

        String resolvedContent = request.getContentText() != null && !request.getContentText().isBlank()
                ? request.getContentText().trim()
                : request.getSummary().trim();
        material.setContentText(resolvedContent);

        String externalUrl = SecurityUrlAndFileValidator.sanitizeExternalUrl(
                request.getExternalUrl(), "externalUrl");
        String normalizedDoi = FacultyMaterialOutlineUtil.normalizeDoi(request.getDoi(), externalUrl);
        if (normalizedDoi == null && request.getDoi() != null && !request.getDoi().isBlank()) {
            normalizedDoi = request.getDoi().trim();
        }
        if (externalUrl == null && normalizedDoi != null) {
            externalUrl = "https://doi.org/" + normalizedDoi;
        }
        material.setExternalUrl(externalUrl);
        material.setDoi(normalizedDoi);

        List<String> outline = request.getSectionOutline() != null && !request.getSectionOutline().isEmpty()
                ? request.getSectionOutline()
                : FacultyMaterialOutlineUtil.detectSectionOutline(resolvedContent, resolvedType);
        material.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(outline));

        material.setRequiredForContact(request.getRequiredForContact() == null || request.getRequiredForContact());
        material.setEstimatedReadMinutes(request.getEstimatedReadMinutes() != null
                ? request.getEstimatedReadMinutes()
                : estimateReadMinutes(material.getContentText()));
        material.setDisplayOrder(request.getDisplayOrder() != null
                ? request.getDisplayOrder()
                : (int) materialRepository.countByFaculty(me));

        FacultyMaterial saved = materialRepository.save(material);
        eventPublisher.publishEvent(new AuditEvent(
                me,
                "FACULTY_MATERIAL_CREATED",
                "FacultyMaterial",
                saved.getId(),
                saved.getTitle()
        ));
        return FacultyMaterialResponse.from(saved, null);
    }

    @Transactional
    public FacultyMaterialResponse uploadMaterial(String title,
                                                  FacultyMaterialType materialType,
                                                  Integer publicationYear,
                                                  String venue,
                                                  String summary,
                                                  String keyTakeaways,
                                                  String contentText,
                                                  String externalUrl,
                                                  boolean requiredForContact,
                                                  Integer estimatedReadMinutes,
                                                  MultipartFile file) {
        return uploadMaterial(
                title,
                materialType,
                publicationYear,
                venue,
                summary,
                keyTakeaways,
                contentText,
                externalUrl,
                null,
                null,
                requiredForContact,
                estimatedReadMinutes,
                file
        );
    }

    @Transactional
    public FacultyMaterialResponse uploadMaterial(String title,
                                                  FacultyMaterialType materialType,
                                                  Integer publicationYear,
                                                  String venue,
                                                  String summary,
                                                  String keyTakeaways,
                                                  String contentText,
                                                  String externalUrl,
                                                  String doi,
                                                  String sectionOutlineRaw,
                                                  boolean requiredForContact,
                                                  Integer estimatedReadMinutes,
                                                  MultipartFile file) {
        User me = userService.getCurrentUser();
        if (title == null || title.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Title is required");
        }
        if (summary == null || summary.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Summary is required");
        }

        String cleanedUrl = SecurityUrlAndFileValidator.sanitizeExternalUrl(externalUrl, "externalUrl");

        FacultyMaterialType resolvedType = materialType != null ? materialType : FacultyMaterialType.PAPER;
        String originalName = null;
        String storedFilePath = null;
        String resolvedContent = contentText != null ? contentText.trim() : "";
        List<String> extractedHeadings = null;

        if (file != null && !file.isEmpty()) {
            if (file.getSize() > MAX_FILE_SIZE_BYTES) {
                throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Uploaded file exceeds the 20 MB limit");
            }
            originalName = SecurityUrlAndFileValidator.sanitizeAndValidateFileName(
                    file.getOriginalFilename(),
                    "material",
                    ALLOWED_EXTENSIONS,
                    "Allowed file types: PDF, DOC, DOCX, PPT, PPTX, TXT, MD"
            );
            String extension = StringUtils.getFilenameExtension(originalName);
            SecurityUrlAndFileValidator.validateUploadedFileMagicBytes(file, extension);

            String basePath = storageProperties.getPath() == null || storageProperties.getPath().isBlank()
                    ? "storage"
                    : storageProperties.getPath();
            Path storageRoot = Paths.get(basePath, "faculty-materials").toAbsolutePath().normalize();
            String storedName = UUID.randomUUID() + "-" + originalName;
            try {
                Files.createDirectories(storageRoot);
                Path destination = storageRoot.resolve(storedName).normalize();
                if (!destination.startsWith(storageRoot)) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name");
                }
                file.transferTo(destination);
                storedFilePath = destination.toString();

                if ("pdf".equalsIgnoreCase(extension)) {
                    FacultyMaterialOutlineUtil.PdfExtractionResult pdfResult =
                            FacultyMaterialOutlineUtil.extractFromPdf(destination.toFile());
                    if (!pdfResult.fullText().isBlank()) {
                        resolvedContent = resolvedContent.isBlank()
                                ? pdfResult.fullText()
                                : resolvedContent + "\n\n" + pdfResult.fullText();
                    }
                    extractedHeadings = pdfResult.sectionOutline();
                } else if (resolvedContent.isBlank() && ("txt".equalsIgnoreCase(extension) || "md".equalsIgnoreCase(extension))) {
                    resolvedContent = Files.readString(destination, StandardCharsets.UTF_8).trim();
                }
            } catch (IOException ex) {
                throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "File upload failed");
            }
        }

        if (resolvedContent.isBlank()) {
            resolvedContent = summary.trim();
        }

        List<String> finalOutline = FacultyMaterialOutlineUtil.fromJsonArray(sectionOutlineRaw);
        if (finalOutline.isEmpty()) {
            finalOutline = extractedHeadings != null && !extractedHeadings.isEmpty()
                    ? extractedHeadings
                    : FacultyMaterialOutlineUtil.detectSectionOutline(resolvedContent, resolvedType);
        }

        String normalizedDoi = FacultyMaterialOutlineUtil.normalizeDoi(doi, cleanedUrl);
        if (normalizedDoi == null && doi != null && !doi.isBlank()) {
            normalizedDoi = doi.trim();
        }
        if (cleanedUrl == null && normalizedDoi != null) {
            cleanedUrl = "https://doi.org/" + normalizedDoi;
        }

        FacultyMaterial material = new FacultyMaterial();
        material.setFaculty(me);
        material.setTitle(title.trim());
        material.setMaterialType(resolvedType);
        material.setPublicationYear(publicationYear);
        material.setVenue(trimToNull(venue));
        material.setSummary(summary.trim());
        material.setKeyTakeaways(trimToNull(keyTakeaways));
        material.setContentText(resolvedContent);
        material.setExternalUrl(cleanedUrl);
        material.setDoi(normalizedDoi);
        material.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(finalOutline));
        material.setFileName(originalName);
        material.setFilePath(storedFilePath);
        material.setRequiredForContact(requiredForContact);
        material.setEstimatedReadMinutes(estimatedReadMinutes != null
                ? estimatedReadMinutes
                : estimateReadMinutes(resolvedContent));
        material.setDisplayOrder((int) materialRepository.countByFaculty(me));

        FacultyMaterial saved = materialRepository.save(material);
        eventPublisher.publishEvent(new AuditEvent(
                me,
                "FACULTY_MATERIAL_UPLOADED",
                "FacultyMaterial",
                saved.getId(),
                saved.getTitle()
        ));
        return FacultyMaterialResponse.from(saved, null);
    }

    @Transactional
    public void deleteMaterial(Long id) {
        User me = userService.getCurrentUser();
        FacultyMaterial material = materialRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty material not found"));

        boolean isOwner = material.getFaculty() != null && material.getFaculty().getId().equals(me.getId());
        boolean isAdmin = me.getRoles().contains(Role.ADMIN);
        if (!isOwner && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only delete your own uploaded materials");
        }

        readRepository.deleteByMaterial(material);

        if (material.getFilePath() != null && !material.getFilePath().isBlank()) {
            try {
                Files.deleteIfExists(Paths.get(material.getFilePath()));
            } catch (IOException ignored) {
                // Best-effort cleanup of stored attachment
            }
        }

        materialRepository.delete(material);
        eventPublisher.publishEvent(new AuditEvent(
                me,
                "FACULTY_MATERIAL_DELETED",
                "FacultyMaterial",
                id,
                material.getTitle()
        ));
    }

    @Transactional(readOnly = true)
    public FacultyMaterial getDownloadableMaterial(Long id) {
        User me = userService.getCurrentUser();
        if (me == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        FacultyMaterial material = materialRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Faculty material not found"));

        boolean isAdmin = me.getRoles() != null && me.getRoles().contains(Role.ADMIN);
        boolean isOwnerFaculty = me.getRoles() != null
                && me.getRoles().contains(Role.FACULTY)
                && material.getFaculty() != null
                && material.getFaculty().getId() != null
                && material.getFaculty().getId().equals(me.getId());
        if (!isAdmin && !isOwnerFaculty) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "Full PDF files are stored privately for AI review verification. Please access the paper via its official DOI link."
            );
        }

        if (material.getFilePath() == null || material.getFilePath().isBlank()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "No file attachment is stored for this material");
        }
        SecurityUrlAndFileValidator.applyNosniffToCurrentResponse();
        return material;
    }

    public Resource loadFile(FacultyMaterial material) {
        try {
            SecurityUrlAndFileValidator.applyNosniffToCurrentResponse();
            Path path = SecurityUrlAndFileValidator.validateStoredPath(material.getFilePath());
            Resource file = new UrlResource(path.toUri());
            if (!file.exists() || !file.isReadable()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "Attached file not found");
            }
            return file;
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Attached file not found");
        }
    }

    private String deriveInstitution(List<ResearchProject> projects) {
        return projects.stream()
                .map(ResearchProject::getInstitution)
                .filter(s -> s != null && !s.isBlank())
                .findFirst()
                .orElse(null);
    }

    private List<String> deriveLabs(List<ResearchProject> projects) {
        Set<String> labs = new LinkedHashSet<>();
        for (ResearchProject p : projects) {
            if (p.getLab() != null && !p.getLab().isBlank()) {
                labs.add(p.getLab().trim());
            }
        }
        return new ArrayList<>(labs);
    }

    private boolean matchesQuery(String q,
                                 User faculty,
                                 FacultyProfile profile,
                                 String institution,
                                 List<String> labs,
                                 List<ResearchProject> projects,
                                 List<FacultyMaterial> materials) {
        if (contains(faculty.getFullName(), q) || contains(institution, q)) {
            return true;
        }
        for (String lab : labs) {
            if (contains(lab, q)) return true;
        }
        if (profile != null && (contains(profile.getDepartment(), q)
                || contains(profile.getExpertise(), q)
                || contains(profile.getResearchInterests(), q)
                || contains(profile.getBio(), q)
                || contains(profile.getPublications(), q))) {
            return true;
        }
        for (ResearchProject p : projects) {
            if (contains(p.getTitle(), q) || contains(p.getField(), q) || contains(p.getTags(), q)) {
                return true;
            }
        }
        for (FacultyMaterial m : materials) {
            if (contains(m.getTitle(), q)
                    || contains(m.getVenue(), q)
                    || contains(m.getSummary(), q)
                    || contains(m.getDoi(), q)) {
                return true;
            }
        }
        return false;
    }

    private boolean contains(String haystack, String needle) {
        return haystack != null && haystack.toLowerCase(Locale.ROOT).contains(needle);
    }

    private String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private int estimateReadMinutes(String text) {
        if (text == null || text.isBlank()) return 5;
        int words = text.trim().split("\\s+").length;
        return Math.max(2, Math.min(45, Math.round(words / 180.0f)));
    }
}

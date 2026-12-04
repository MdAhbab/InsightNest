package com.insightnest.resource;

import com.insightnest.common.Specs;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.config.SecurityUrlAndFileValidator;
import com.insightnest.config.StorageProperties;
import com.insightnest.exception.ApiException;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class LibraryResourceService {
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "pdf", "doc", "docx", "ppt", "pptx", "csv", "json", "zip", "txt", "md"
    );
    private static final long MAX_FILE_SIZE_BYTES = 20L * 1024 * 1024;

    private final LibraryResourceRepository resourceRepository;
    private final UserService userService;
    private final StorageProperties storageProperties;
    private final ApplicationEventPublisher eventPublisher;

    public LibraryResourceService(LibraryResourceRepository resourceRepository,
                                  UserService userService,
                                  StorageProperties storageProperties,
                                  ApplicationEventPublisher eventPublisher) {
        this.resourceRepository = resourceRepository;
        this.userService = userService;
        this.storageProperties = storageProperties;
        this.eventPublisher = eventPublisher;
    }

    public Page<LibraryResource> list(Pageable pageable) {
        return list(null, null, null, pageable);
    }

    public Page<LibraryResource> list(String q, String field, String resourceType, Pageable pageable) {
        boolean hasFilter = (q != null && !q.isBlank())
                || (field != null && !field.isBlank())
                || (resourceType != null && !resourceType.isBlank() && !"ALL".equalsIgnoreCase(resourceType.trim()));
        if (!hasFilter) {
            return resourceRepository.findAll(pageable);
        }
        Specification<LibraryResource> fieldSpec = (field == null || field.isBlank()) ? null
                : (root, query, cb) -> cb.like(cb.lower(root.get("field")),
                "%" + field.trim().toLowerCase(Locale.ROOT) + "%");
        String normalizedType = (resourceType != null && "ALL".equalsIgnoreCase(resourceType.trim()))
                ? null : resourceType;

        Specification<LibraryResource> spec = Specification.allOf(Arrays.asList(
                Specs.containsAny(q, "title", "description", "author", "field"),
                fieldSpec,
                Specs.equalsIgnoreCase("resourceType", normalizedType)
        ));
        return resourceRepository.findAll(spec, pageable);
    }

    public LibraryResource getById(Long id) {
        return resourceRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Resource not found"));
    }

    public LibraryResource upload(String title, String description, boolean publicAccess,
                                  String author, Integer year, Integer pages, String field,
                                  MultipartFile file) {
        return upload(title, description, publicAccess, author, year, pages, field, null, file);
    }

    public LibraryResource upload(String title, String description, boolean publicAccess,
                                  String author, Integer year, Integer pages, String field,
                                  String resourceType, MultipartFile file) {
        User user = userService.getCurrentUser();
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "File is required");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Uploaded file exceeds the 20 MB limit");
        }

        String originalName = SecurityUrlAndFileValidator.sanitizeAndValidateFileName(
                file.getOriginalFilename(),
                "resource",
                ALLOWED_EXTENSIONS,
                "Allowed file types: PDF, DOC, DOCX, PPT, PPTX, CSV, JSON, ZIP, TXT, MD"
        );
        String extension = StringUtils.getFilenameExtension(originalName);
        SecurityUrlAndFileValidator.validateUploadedFileMagicBytes(file, extension);

        String storedName = UUID.randomUUID() + "-" + originalName;
        String baseStoragePath = (storageProperties == null
                || storageProperties.getPath() == null
                || storageProperties.getPath().isBlank())
                ? "storage"
                : storageProperties.getPath();
        Path storageRoot = Paths.get(baseStoragePath).toAbsolutePath().normalize();
        try {
            Files.createDirectories(storageRoot);
            Path destination = storageRoot.resolve(storedName).normalize();
            if (!destination.startsWith(storageRoot)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name");
            }
            file.transferTo(destination);

            LibraryResource resource = new LibraryResource();
            resource.setTitle(title);
            resource.setDescription(description);
            resource.setFileName(originalName);
            resource.setFilePath(destination.toString());
            resource.setFileSize(file.getSize());
            resource.setPublicAccess(publicAccess);
            resource.setAuthor(author);
            resource.setYear(year);
            resource.setPages(pages);
            resource.setField(field);
            String resolvedType = (resourceType != null && !resourceType.isBlank())
                    ? resourceType.trim().toUpperCase(Locale.ROOT)
                    : deriveResourceType(extension);
            resource.setResourceType(resolvedType);
            resource.setUploader(user);
            LibraryResource saved = resourceRepository.save(resource);
            eventPublisher.publishEvent(new AuditEvent(user, "RESOURCE_UPLOADED", "Resource",
                    saved.getId(), originalName));
            return saved;
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "File upload failed");
        }
    }

    @Transactional
    public void delete(Long id) {
        User me = userService.getCurrentUser();
        LibraryResource resource = resourceRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Resource not found"));
        boolean isOwner = resource.getUploader() != null && resource.getUploader().getId().equals(me.getId());
        boolean isAdmin = me.getRoles() != null && me.getRoles().contains(Role.ADMIN);
        if (!isOwner && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the uploader or an admin can delete this resource");
        }
        if (resource.getFilePath() != null && !resource.getFilePath().isBlank()) {
            try {
                Files.deleteIfExists(Paths.get(resource.getFilePath()));
            } catch (IOException ignored) {
                // Best-effort cleanup
            }
        }
        resourceRepository.delete(resource);
        eventPublisher.publishEvent(new AuditEvent(me, "RESOURCE_DELETED", "Resource", id, resource.getTitle()));
    }

    public LibraryResource getDownloadable(Long id) {
        LibraryResource resource = resourceRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Resource not found"));
        if (!resource.isPublicAccess() && !isAuthenticated()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Login required to download this resource");
        }
        SecurityUrlAndFileValidator.applyNosniffToCurrentResponse();
        return resource;
    }

    public Resource loadFile(LibraryResource resource) {
        try {
            SecurityUrlAndFileValidator.applyNosniffToCurrentResponse();
            Path path = SecurityUrlAndFileValidator.validateStoredPath(resource.getFilePath());
            Resource file = new UrlResource(path.toUri());
            if (!file.exists() || !file.isReadable()) {
                throw new ApiException(HttpStatus.NOT_FOUND, "File not found");
            }
            return file;
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.NOT_FOUND, "File not found");
        }
    }

    public String deriveResourceType(String extension) {
        if (extension == null) return "PDF";
        return switch (extension.toLowerCase(Locale.ROOT)) {
            case "pdf" -> "PDF";
            case "ppt", "pptx" -> "SLIDES";
            case "csv", "json", "zip" -> "DATASET";
            case "doc", "docx", "txt", "md" -> "PAPER";
            default -> "PDF";
        };
    }

    private boolean isAuthenticated() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getPrincipal() instanceof User;
    }
}

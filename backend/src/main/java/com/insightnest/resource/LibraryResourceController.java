package com.insightnest.resource;

import com.insightnest.resource.dto.ResourceResponse;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

@RestController
@RequestMapping("/api/v1/resources")
public class LibraryResourceController {
    private final LibraryResourceService resourceService;

    public LibraryResourceController(LibraryResourceService resourceService) {
        this.resourceService = resourceService;
    }

    @GetMapping
    public Page<ResourceResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String field,
            @RequestParam(required = false) String resourceType,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return resourceService.list(q, field, resourceType, pageable).map(ResourceResponse::from);
    }

    @GetMapping("/{id}")
    public ResourceResponse get(@PathVariable Long id) {
        return ResourceResponse.from(resourceService.getById(id));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('LEARNER','FACULTY','ADMIN')")
    public ResourceResponse upload(@RequestParam String title,
                                   @RequestParam(required = false) String description,
                                   @RequestParam(defaultValue = "true") boolean publicAccess,
                                   @RequestParam(required = false) String author,
                                   @RequestParam(required = false) Integer year,
                                   @RequestParam(required = false) Integer pages,
                                   @RequestParam(required = false) String field,
                                   @RequestParam(required = false) String resourceType,
                                   @RequestParam MultipartFile file) {
        return ResourceResponse.from(resourceService.upload(title, description, publicAccess,
                author, year, pages, field, resourceType, file));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("isAuthenticated()")
    public void delete(@PathVariable Long id) {
        resourceService.delete(id);
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<Resource> download(
            @PathVariable Long id,
            @RequestParam(required = false, defaultValue = "false") boolean inline) {
        LibraryResource resource = resourceService.getDownloadable(id);
        Resource file = resourceService.loadFile(resource);
        String encodedName = URLEncoder.encode(resource.getFileName(), StandardCharsets.UTF_8).replace("+", "%20");
        String dispositionType = inline ? "inline" : "attachment";
        MediaType contentType = inline ? detectMediaType(resource.getFileName()) : MediaType.APPLICATION_OCTET_STREAM;
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        dispositionType + "; filename*=UTF-8''" + encodedName)
                .contentType(contentType)
                .body(file);
    }

    private MediaType detectMediaType(String fileName) {
        String ext = StringUtils.getFilenameExtension(fileName);
        if (ext == null) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        return switch (ext.toLowerCase(Locale.ROOT)) {
            case "pdf" -> MediaType.APPLICATION_PDF;
            case "txt", "md", "csv" -> new MediaType("text", "plain", StandardCharsets.UTF_8);
            case "json" -> MediaType.APPLICATION_JSON;
            default -> MediaType.APPLICATION_OCTET_STREAM;
        };
    }
}

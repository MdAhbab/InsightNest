package com.insightnest.contact;

import com.insightnest.contact.dto.ContactRequestDto;
import com.insightnest.contact.dto.ContactResponse;
import com.insightnest.contact.dto.ContactStatusRequest;
import com.insightnest.exception.ApiException;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Locale;

@RestController
@RequestMapping("/api/v1/contact")
public class ContactController {
    private static final int MAX_PAGE_SIZE = 100;
    private static final int DEFAULT_PAGE_SIZE = 20;

    private final ContactRepository contactRepository;

    public ContactController(ContactRepository contactRepository) {
        this.contactRepository = contactRepository;
    }

    @PostMapping
    public ContactResponse create(@Valid @RequestBody ContactRequestDto request) {
        ContactRequest contact = new ContactRequest();
        contact.setName(request.getName().trim());
        contact.setEmail(request.getEmail().trim().toLowerCase(Locale.ROOT));
        contact.setSubject(request.getSubject().trim());
        contact.setMessage(request.getMessage().trim());
        return ContactResponse.from(contactRepository.save(contact));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public Page<ContactResponse> list(
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return contactRepository.findAll(sanitizePageable(pageable)).map(ContactResponse::from);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ContactResponse updateStatus(@PathVariable Long id, @Valid @RequestBody ContactStatusRequest request) {
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Contact message id is required");
        }
        ContactRequest contact = contactRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Contact message not found"));
        contact.setStatus(request.getStatus());
        return ContactResponse.from(contactRepository.save(contact));
    }

    private static Pageable sanitizePageable(Pageable pageable) {
        Sort defaultSort = Sort.by(Sort.Direction.DESC, "createdAt");
        if (pageable == null || pageable.isUnpaged()) {
            return PageRequest.of(0, DEFAULT_PAGE_SIZE, defaultSort);
        }
        int page = Math.max(0, pageable.getPageNumber());
        int rawSize = pageable.getPageSize();
        int size = rawSize <= 0 ? DEFAULT_PAGE_SIZE : Math.min(MAX_PAGE_SIZE, rawSize);
        Sort sort = pageable.getSort().isSorted() ? pageable.getSort() : defaultSort;
        return PageRequest.of(page, size, sort);
    }
}

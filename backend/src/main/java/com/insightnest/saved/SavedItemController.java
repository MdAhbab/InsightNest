package com.insightnest.saved;

import com.insightnest.saved.dto.SavedItemRequest;
import com.insightnest.saved.dto.SavedItemResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/saved-items")
@PreAuthorize("isAuthenticated()")
public class SavedItemController {
    private final SavedItemService savedItemService;

    public SavedItemController(SavedItemService savedItemService) {
        this.savedItemService = savedItemService;
    }

    @GetMapping
    public List<SavedItemResponse> list() {
        return savedItemService.listMineEnriched();
    }

    @PostMapping
    public SavedItemResponse create(@Valid @RequestBody SavedItemRequest request) {
        return savedItemService.saveEnriched(request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        savedItemService.delete(id);
    }
}

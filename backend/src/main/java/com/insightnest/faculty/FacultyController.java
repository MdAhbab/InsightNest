package com.insightnest.faculty;

import com.insightnest.faculty.dto.CreateFacultyMaterialRequest;
import com.insightnest.faculty.dto.FacultyDirectoryItemResponse;
import com.insightnest.faculty.dto.FacultyHubResponse;
import com.insightnest.faculty.dto.FacultyMaterialResponse;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.faculty.dto.InterviewReplyRequest;
import com.insightnest.faculty.dto.InterviewSessionResponse;
import com.insightnest.faculty.dto.MarkMaterialReadRequest;
import com.insightnest.faculty.dto.PaperReviewVerdictDto;
import com.insightnest.faculty.dto.StartInterviewRequest;
import com.insightnest.faculty.dto.UpdateFacultyMaterialRequest;
import com.insightnest.faculty.dto.VerifyPaperReviewRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/v1/faculty")
public class FacultyController {

    private final FacultyMaterialService materialService;
    private final FacultyGateService gateService;
    private final FacultyInterviewService interviewService;
    private final PaperReviewJudgeService reviewJudgeService;

    public FacultyController(FacultyMaterialService materialService,
                             FacultyGateService gateService,
                             FacultyInterviewService interviewService) {
        this(materialService, gateService, interviewService, null);
    }

    @Autowired
    public FacultyController(FacultyMaterialService materialService,
                             FacultyGateService gateService,
                             FacultyInterviewService interviewService,
                             PaperReviewJudgeService reviewJudgeService) {
        this.materialService = materialService;
        this.gateService = gateService;
        this.interviewService = interviewService;
        this.reviewJudgeService = reviewJudgeService;
    }

    // ─── Directory & Hub ───────────────────────────────────────────────────────

    @GetMapping
    public List<FacultyDirectoryItemResponse> listDirectory(@RequestParam(required = false) String q) {
        return materialService.listDirectory(q);
    }

    @GetMapping("/{facultyId}")
    public FacultyHubResponse getFacultyHub(@PathVariable Long facultyId) {
        return materialService.getFacultyHub(facultyId);
    }

    @GetMapping("/{facultyId}/gate-status")
    public GateStatusResponse getGateStatus(@PathVariable Long facultyId) {
        return gateService.getGateStatusForCurrentUser(facultyId);
    }

    // ─── Faculty Uploaded Works & Reading Gate ─────────────────────────────────

    @GetMapping("/materials/me")
    @PreAuthorize("hasAnyRole('FACULTY','ADMIN')")
    public List<FacultyMaterialResponse> listMyMaterials() {
        return materialService.listMyMaterials();
    }

    @PostMapping("/materials")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FACULTY','ADMIN')")
    public FacultyMaterialResponse createMaterial(@Valid @RequestBody CreateFacultyMaterialRequest request) {
        return materialService.createMaterial(request);
    }

    @PutMapping("/materials/{id}")
    @PreAuthorize("hasAnyRole('FACULTY','ADMIN')")
    public FacultyMaterialResponse updateMaterial(@PathVariable Long id,
                                                  @RequestBody UpdateFacultyMaterialRequest request) {
        return materialService.updateMaterial(id, request);
    }

    @PostMapping(value = "/materials/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FACULTY','ADMIN')")
    public FacultyMaterialResponse uploadMaterial(
            @RequestParam String title,
            @RequestParam(defaultValue = "PAPER") FacultyMaterialType materialType,
            @RequestParam(required = false) Integer publicationYear,
            @RequestParam(required = false) String venue,
            @RequestParam String summary,
            @RequestParam(required = false) String keyTakeaways,
            @RequestParam(required = false) String contentText,
            @RequestParam(required = false) String externalUrl,
            @RequestParam(required = false) String doi,
            @RequestParam(required = false) String sectionOutline,
            @RequestParam(defaultValue = "true") boolean requiredForContact,
            @RequestParam(required = false) Integer estimatedReadMinutes,
            @RequestParam(required = false) MultipartFile file) {
        return materialService.uploadMaterial(
                title,
                materialType,
                publicationYear,
                venue,
                summary,
                keyTakeaways,
                contentText,
                externalUrl,
                doi,
                sectionOutline,
                requiredForContact,
                estimatedReadMinutes,
                file
        );
    }

    @GetMapping("/materials/{id}/download")
    public ResponseEntity<Resource> downloadMaterial(@PathVariable Long id) {
        FacultyMaterial material = materialService.getDownloadableMaterial(id);
        Resource file = materialService.loadFile(material);
        String filename = material.getFileName() != null ? material.getFileName() : "faculty-material";
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(filename, StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(file);
    }

    @DeleteMapping("/materials/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('FACULTY','ADMIN')")
    public void deleteMaterial(@PathVariable Long id) {
        materialService.deleteMaterial(id);
    }

    @PostMapping("/materials/{id}/mark-read")
    public GateStatusResponse markMaterialRead(@PathVariable Long id,
                                               @Valid @RequestBody(required = false) MarkMaterialReadRequest request) {
        return gateService.markMaterialRead(id, request);
    }

    @PostMapping("/materials/{id}/verify-review")
    public PaperReviewVerdictDto verifyMaterialReview(@PathVariable Long id,
                                                      @RequestBody VerifyPaperReviewRequest request) {
        return reviewJudgeService.verifyReview(id, request);
    }

    // ─── AI Faculty Interview Simulator (Gemini) ───────────────────────────────

    @PostMapping("/{facultyId}/interview/start")
    @ResponseStatus(HttpStatus.CREATED)
    public InterviewSessionResponse startInterview(@PathVariable Long facultyId,
                                                   @Valid @RequestBody(required = false) StartInterviewRequest request) {
        return interviewService.startInterview(facultyId, request);
    }

    @PostMapping("/interview/{sessionId}/reply")
    public InterviewSessionResponse replyToInterview(@PathVariable Long sessionId,
                                                     @Valid @RequestBody InterviewReplyRequest request) {
        return interviewService.reply(sessionId, request);
    }

    @PostMapping("/interview/{sessionId}/finish")
    public InterviewSessionResponse finishInterview(@PathVariable Long sessionId) {
        return interviewService.finishInterview(sessionId);
    }

    @GetMapping("/interview/me")
    public List<InterviewSessionResponse> listMyInterviews(@RequestParam(required = false) Long facultyId) {
        return interviewService.listMyInterviews(facultyId);
    }
}

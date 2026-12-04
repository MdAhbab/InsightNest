package com.insightnest.ml;

import com.insightnest.ml.dto.AdmissionReadinessDto;
import com.insightnest.ml.dto.AdmissionReadinessRequest;
import com.insightnest.ml.dto.ResearchClusterDto;
import com.insightnest.ml.dto.SimilarEntityItemDto;
import com.insightnest.ml.dto.TextClassificationDto;
import com.insightnest.ml.dto.TextClassificationRequest;
import com.insightnest.ml.dto.VectorStatusDto;
import com.insightnest.ml.vector.SemanticVectorStoreService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/ml")
public class MlController {

    private final SemanticVectorStoreService vectorStoreService;
    private final KMeansPlusPlusClusterer clusterer;
    private final AdmissionLikelihoodModel admissionLikelihoodModel;
    private final AcademicNaiveBayesClassifier naiveBayesClassifier;

    public MlController(
            SemanticVectorStoreService vectorStoreService,
            KMeansPlusPlusClusterer clusterer,
            AdmissionLikelihoodModel admissionLikelihoodModel,
            AcademicNaiveBayesClassifier naiveBayesClassifier
    ) {
        this.vectorStoreService = vectorStoreService;
        this.clusterer = clusterer;
        this.admissionLikelihoodModel = admissionLikelihoodModel;
        this.naiveBayesClassifier = naiveBayesClassifier;
    }

    @GetMapping("/vector-status")
    public VectorStatusDto getVectorStatus() {
        return vectorStoreService.getVectorStatus();
    }

    @GetMapping("/similar/{entityType}/{entityId}")
    public List<SimilarEntityItemDto> getSimilarEntities(
            @PathVariable String entityType,
            @PathVariable Long entityId,
            @RequestParam(defaultValue = "4") int limit
    ) {
        return vectorStoreService.similarToEntity(entityType, entityId, limit);
    }

    @GetMapping("/clusters")
    public List<ResearchClusterDto> getResearchClusters(
            @RequestParam(defaultValue = "4") int k
    ) {
        return clusterer.clusterOpportunities(k);
    }

    @PostMapping("/admission-readiness")
    public AdmissionReadinessDto evaluateAdmissionReadiness(
            @RequestBody AdmissionReadinessRequest request
    ) {
        return admissionLikelihoodModel.evaluate(request);
    }

    @PostMapping("/classify-text")
    public TextClassificationDto classifyAcademicText(
            @RequestBody TextClassificationRequest request
    ) {
        return naiveBayesClassifier.classify(request);
    }
}

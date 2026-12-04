package com.insightnest.ml.vector;

import com.insightnest.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

@Entity
@Table(
        name = "vector_embeddings",
        indexes = {
                @Index(name = "idx_vector_entity_type", columnList = "entityType"),
                @Index(name = "idx_vector_entity_type_id", columnList = "entityType, entityId")
        }
)
public class VectorDocument extends BaseEntity {

    @Column(nullable = false, unique = true, length = 120)
    private String docKey;

    @Column(nullable = false, length = 32)
    private String entityType;

    @Column(nullable = false)
    private Long entityId;

    @Column(nullable = false, length = 500)
    private String title;

    @Column(length = 500)
    private String subtitle;

    @Column(length = 255)
    private String route;

    @Column(columnDefinition = "TEXT")
    private String keywordsCsv;

    @Column(nullable = false, length = 64)
    private String contentHash;

    @Column(nullable = false, length = 64)
    private String provider;

    @Column(nullable = false)
    private int dimension;

    @Column(columnDefinition = "MEDIUMTEXT", nullable = false)
    private String vectorJson;

    public String getDocKey() {
        return docKey;
    }

    public void setDocKey(String docKey) {
        this.docKey = docKey;
    }

    public String getEntityType() {
        return entityType;
    }

    public void setEntityType(String entityType) {
        this.entityType = entityType;
    }

    public Long getEntityId() {
        return entityId;
    }

    public void setEntityId(Long entityId) {
        this.entityId = entityId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getSubtitle() {
        return subtitle;
    }

    public void setSubtitle(String subtitle) {
        this.subtitle = subtitle;
    }

    public String getRoute() {
        return route;
    }

    public void setRoute(String route) {
        this.route = route;
    }

    public String getKeywordsCsv() {
        return keywordsCsv;
    }

    public void setKeywordsCsv(String keywordsCsv) {
        this.keywordsCsv = keywordsCsv;
    }

    public String getContentHash() {
        return contentHash;
    }

    public void setContentHash(String contentHash) {
        this.contentHash = contentHash;
    }

    public String getProvider() {
        return provider;
    }

    public void setProvider(String provider) {
        this.provider = provider;
    }

    public int getDimension() {
        return dimension;
    }

    public void setDimension(int dimension) {
        this.dimension = dimension;
    }

    public String getVectorJson() {
        return vectorJson;
    }

    public void setVectorJson(String vectorJson) {
        this.vectorJson = vectorJson;
    }
}

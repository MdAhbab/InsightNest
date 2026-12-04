package com.insightnest.admin.ai;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * Singleton persistent row (id = 1) storing Admin-configured runtime AI routing,
 * AES-256-GCM encrypted API keys, explicit clear flags, ordered model cascades,
 * and sampling parameters.
 */
@Entity
@Table(name = "ai_runtime_configs")
public class AiRuntimeConfig {

    public static final Long SINGLETON_ID = 1L;

    @Id
    private Long id = SINGLETON_ID;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(length = 1024)
    private String geminiPrimaryKeyEnc;

    @Column(nullable = false)
    private boolean geminiPrimaryCleared = false;

    @Column(length = 1024)
    private String geminiFallbackKeyEnc;

    @Column(nullable = false)
    private boolean geminiFallbackCleared = false;

    @Column(length = 1024)
    private String groqPrimaryKeyEnc;

    @Column(nullable = false)
    private boolean groqPrimaryCleared = false;

    @Column(length = 1024)
    private String groqFallbackKeyEnc;

    @Column(nullable = false)
    private boolean groqFallbackCleared = false;

    @Column(columnDefinition = "TEXT")
    private String providerOrderJson;

    @Column(columnDefinition = "TEXT")
    private String geminiModelsJson;

    @Column(columnDefinition = "TEXT")
    private String groqModelsJson;

    private Double temperature;

    private Integer timeoutSeconds;

    private Instant updatedAt;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getGeminiPrimaryKeyEnc() {
        return geminiPrimaryKeyEnc;
    }

    public void setGeminiPrimaryKeyEnc(String geminiPrimaryKeyEnc) {
        this.geminiPrimaryKeyEnc = geminiPrimaryKeyEnc;
    }

    public boolean isGeminiPrimaryCleared() {
        return geminiPrimaryCleared;
    }

    public void setGeminiPrimaryCleared(boolean geminiPrimaryCleared) {
        this.geminiPrimaryCleared = geminiPrimaryCleared;
    }

    public String getGeminiFallbackKeyEnc() {
        return geminiFallbackKeyEnc;
    }

    public void setGeminiFallbackKeyEnc(String geminiFallbackKeyEnc) {
        this.geminiFallbackKeyEnc = geminiFallbackKeyEnc;
    }

    public boolean isGeminiFallbackCleared() {
        return geminiFallbackCleared;
    }

    public void setGeminiFallbackCleared(boolean geminiFallbackCleared) {
        this.geminiFallbackCleared = geminiFallbackCleared;
    }

    public String getGroqPrimaryKeyEnc() {
        return groqPrimaryKeyEnc;
    }

    public void setGroqPrimaryKeyEnc(String groqPrimaryKeyEnc) {
        this.groqPrimaryKeyEnc = groqPrimaryKeyEnc;
    }

    public boolean isGroqPrimaryCleared() {
        return groqPrimaryCleared;
    }

    public void setGroqPrimaryCleared(boolean groqPrimaryCleared) {
        this.groqPrimaryCleared = groqPrimaryCleared;
    }

    public String getGroqFallbackKeyEnc() {
        return groqFallbackKeyEnc;
    }

    public void setGroqFallbackKeyEnc(String groqFallbackKeyEnc) {
        this.groqFallbackKeyEnc = groqFallbackKeyEnc;
    }

    public boolean isGroqFallbackCleared() {
        return groqFallbackCleared;
    }

    public void setGroqFallbackCleared(boolean groqFallbackCleared) {
        this.groqFallbackCleared = groqFallbackCleared;
    }

    public String getProviderOrderJson() {
        return providerOrderJson;
    }

    public void setProviderOrderJson(String providerOrderJson) {
        this.providerOrderJson = providerOrderJson;
    }

    public String getGeminiModelsJson() {
        return geminiModelsJson;
    }

    public void setGeminiModelsJson(String geminiModelsJson) {
        this.geminiModelsJson = geminiModelsJson;
    }

    public String getGroqModelsJson() {
        return groqModelsJson;
    }

    public void setGroqModelsJson(String groqModelsJson) {
        this.groqModelsJson = groqModelsJson;
    }

    public Double getTemperature() {
        return temperature;
    }

    public void setTemperature(Double temperature) {
        this.temperature = temperature;
    }

    public Integer getTimeoutSeconds() {
        return timeoutSeconds;
    }

    public void setTimeoutSeconds(Integer timeoutSeconds) {
        this.timeoutSeconds = timeoutSeconds;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }
}

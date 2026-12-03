package com.insightnest.faculty;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

@Entity
@Table(
        name = "faculty_material_reads",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_faculty_material_reader",
                columnNames = {"material_id", "reader_id"}
        )
)
public class FacultyMaterialRead extends BaseEntity {

    @ManyToOne(optional = false)
    @JoinColumn(name = "material_id", nullable = false)
    private FacultyMaterial material;

    @ManyToOne(optional = false)
    @JoinColumn(name = "reader_id", nullable = false)
    private User reader;

    @Column(columnDefinition = "TEXT")
    private String reflectionNote;

    @Column(nullable = false)
    private Instant readAt = Instant.now();

    public FacultyMaterial getMaterial() {
        return material;
    }

    public void setMaterial(FacultyMaterial material) {
        this.material = material;
    }

    public User getReader() {
        return reader;
    }

    public void setReader(User reader) {
        this.reader = reader;
    }

    public String getReflectionNote() {
        return reflectionNote;
    }

    public void setReflectionNote(String reflectionNote) {
        this.reflectionNote = reflectionNote;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public void setReadAt(Instant readAt) {
        this.readAt = readAt;
    }
}

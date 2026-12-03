package com.insightnest.user.dto;

import com.insightnest.user.Role;
import jakarta.validation.constraints.NotEmpty;

import java.util.Set;

public class UpdateUserRolesRequest {
    @NotEmpty
    private Set<Role> roles;
    private Long representedUniversityId;
    private boolean representedUniversityIdSpecified;

    public Set<Role> getRoles() {
        return roles;
    }

    public void setRoles(Set<Role> roles) {
        this.roles = roles;
    }

    public Long getRepresentedUniversityId() {
        return representedUniversityId;
    }

    public void setRepresentedUniversityId(Long representedUniversityId) {
        this.representedUniversityId = representedUniversityId;
        this.representedUniversityIdSpecified = true;
    }

    public boolean isRepresentedUniversityIdSpecified() {
        return representedUniversityIdSpecified;
    }
}

package com.insightnest.auth;

import com.insightnest.auth.dto.AuthResponse;
import com.insightnest.auth.dto.LoginRequest;
import com.insightnest.auth.dto.PersonaLoginRequest;
import com.insightnest.auth.dto.RefreshRequest;
import com.insightnest.auth.dto.RegisterRequest;
import com.insightnest.auth.dto.ShowcasePersonaDto;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @GetMapping("/personas")
    public List<ShowcasePersonaDto> listPersonas() {
        return authService.listPersonas();
    }

    @PostMapping("/persona-login")
    public AuthResponse personaLogin(@Valid @RequestBody PersonaLoginRequest request) {
        return authService.personaLogin(request);
    }

    @PostMapping("/register")
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        return authService.register(request);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/refresh")
    public AuthResponse refresh(@Valid @RequestBody RefreshRequest request) {
        return authService.refresh(request);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@Valid @RequestBody RefreshRequest request) {
        authService.logout(request);
    }
}

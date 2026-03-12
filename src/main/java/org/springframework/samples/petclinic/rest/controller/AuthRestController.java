package org.springframework.samples.petclinic.rest.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.samples.petclinic.model.User;
import org.springframework.samples.petclinic.repository.UserRepository;
import org.springframework.samples.petclinic.rest.dto.LoginRequestDto;
import org.springframework.samples.petclinic.rest.dto.LoginResponseDto;
import org.springframework.web.bind.annotation.*;

/**
 * REST controller for authentication.
 */
@RestController
@CrossOrigin(exposedHeaders = "errors, content-type")
@RequestMapping("api/auth")
public class AuthRestController {

    private final UserRepository userRepository;

    public AuthRestController(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponseDto> login(@RequestBody LoginRequestDto loginRequest) {
        // Look up user by username
        User user = userRepository.findByUsername(loginRequest.getUsername());

        // Check if user exists
        if (user == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(new LoginResponseDto(null, "Invalid username or password"));
        }

        // Check if password matches
        // Password in DB has format like "{noop}admin" - extract the actual password
        String storedPassword = user.getPassword();
        String actualPassword = storedPassword;

        // Remove password encoder prefix if present (e.g., {noop}, {bcrypt})
        if (storedPassword != null && storedPassword.startsWith("{")) {
            int endBrace = storedPassword.indexOf("}");
            if (endBrace > 0) {
                actualPassword = storedPassword.substring(endBrace + 1);
            }
        }

        if (!actualPassword.equals(loginRequest.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(new LoginResponseDto(null, "Invalid username or password"));
        }

        // Check if user is enabled
        if (user.getEnabled() == null || !user.getEnabled()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(new LoginResponseDto(null, "Invalid username or password"));
        }

        // Login successful
        return ResponseEntity.ok(new LoginResponseDto(user.getUsername(), "Login successful"));
    }
}


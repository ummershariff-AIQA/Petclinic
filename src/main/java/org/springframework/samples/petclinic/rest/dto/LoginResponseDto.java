package org.springframework.samples.petclinic.rest.dto;

/**
 * DTO for login response.
 */
public class LoginResponseDto {

    private String username;
    private String message;

    public LoginResponseDto() {
    }

    public LoginResponseDto(String username, String message) {
        this.username = username;
        this.message = message;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}


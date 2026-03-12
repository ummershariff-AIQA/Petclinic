package org.springframework.samples.petclinic.rest.dto;

/**
 * DTO for login request containing username and password.
 */
public class LoginRequestDto {

    private String username;
    private String password;

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }
}


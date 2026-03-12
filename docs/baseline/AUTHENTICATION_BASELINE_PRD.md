# Authentication & User Management - Baseline Technical PRD

<!-- ======================================================================
     DOCUMENT METADATA - DO NOT DELETE OR MODIFY THIS SECTION
     This section must be preserved by all AI agents during updates.
     ====================================================================== -->

| Field             | Value                                                    |
| ----------------- | -------------------------------------------------------- |
| **Created**       | January 10, 2026                                         |
| **Version**       | 1.0 - Initial                                            |
| **Version Notes** | Baseline documentation of existing authentication system |

<!-- END DOCUMENT METADATA ================================================ -->

---

## Overview

This document describes the existing authentication and user management system in the Spring PetClinic ReactJS application. The system provides HTTP Basic authentication with JDBC-backed user storage and role-based access control. Authentication is toggleable via configuration and is disabled by default.

---

## Business Requirements

### Authentication

- System supports optional HTTP Basic authentication
- Authentication can be enabled/disabled via configuration property
- When disabled, all API endpoints are publicly accessible
- When enabled, all API endpoints require authentication

### User Management

- Administrators can create new user accounts via API
- Each user must have at least one role assigned
- User accounts can be enabled or disabled

### Authorization

- System uses role-based access control (RBAC)
- API endpoints are protected with role-specific requirements
- Three predefined roles exist: OWNER_ADMIN, VET_ADMIN, ADMIN

---

## Technical Requirements

### Database Schema

The authentication system uses two tables: `users` and `roles`.

**Note**: This application does not use a database migration framework (no Flyway or Liquibase). Schema changes are managed via plain SQL scripts (`initDB.sql`, `populateDB.sql`) that execute on application startup. This works for in-memory databases but would need to be replaced with proper migrations for production use.

#### Users Table

```sql
CREATE TABLE users (
  username VARCHAR(20) NOT NULL,
  password VARCHAR(20) NOT NULL,
  enabled  BOOLEAN DEFAULT TRUE NOT NULL,
  PRIMARY KEY (username)
);
```

| Column     | Type        | Constraints  | Description                         |
| ---------- | ----------- | ------------ | ----------------------------------- |
| `username` | VARCHAR(20) | PRIMARY KEY  | Unique user identifier              |
| `password` | VARCHAR(20) | NOT NULL     | User password (with encoder prefix) |
| `enabled`  | BOOLEAN     | DEFAULT TRUE | Account active status               |

#### Roles Table

```sql
CREATE TABLE roles (
  id       INTEGER IDENTITY PRIMARY KEY,
  username VARCHAR(20) NOT NULL,
  role     VARCHAR(20) NOT NULL
);

ALTER TABLE roles ADD CONSTRAINT fk_username
  FOREIGN KEY (username) REFERENCES users (username);

CREATE INDEX fk_username_idx ON roles (username);
```

| Column     | Type        | Constraints           | Description                  |
| ---------- | ----------- | --------------------- | ---------------------------- |
| `id`       | INTEGER     | PRIMARY KEY, IDENTITY | Auto-generated role ID       |
| `username` | VARCHAR(20) | FK -> users(username) | Reference to user            |
| `role`     | VARCHAR(20) | NOT NULL              | Role name (e.g., ROLE_ADMIN) |

#### Entity Relationship

```
users (1) ─────< (N) roles
         username
```

#### Seed Data

```sql
INSERT INTO users(username, password, enabled) VALUES ('admin', '{noop}admin', true);

INSERT INTO roles (username, role) VALUES ('admin', 'ROLE_OWNER_ADMIN');
INSERT INTO roles (username, role) VALUES ('admin', 'ROLE_VET_ADMIN');
INSERT INTO roles (username, role) VALUES ('admin', 'ROLE_ADMIN');
```

**Note**: The `{noop}` prefix indicates no password encoding (plain text). This is for development only.

---

### Entity Layer (JPA)

#### User Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/User.java`

```java
@Entity
@Table(name = "users")
public class User {

    @Id
    @Column(name = "username")
    private String username;

    @Column(name = "password")
    private String password;

    @Column(name = "enabled")
    private Boolean enabled;

    @OneToMany(cascade = CascadeType.ALL, mappedBy = "user", fetch = FetchType.EAGER)
    private Set<Role> roles;

    // Getters, setters, and addRole() helper method
}
```

**Key Characteristics**:

- Primary key is `username` (not auto-generated ID)
- Password stored as plain string (encoding handled by Spring Security)
- Eager fetch of roles for authentication checks
- Cascading operations for role management

#### Role Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/Role.java`

```java
@Entity
@Table(name = "roles", uniqueConstraints =
    @UniqueConstraint(columnNames = {"username", "role"}))
public class Role extends BaseEntity {

    @ManyToOne
    @JoinColumn(name = "username")
    @JsonIgnore
    private User user;

    @Column(name = "role")
    private String name;

    // Getters and setters
}
```

**Key Characteristics**:

- Extends `BaseEntity` for auto-generated integer ID
- Unique constraint prevents duplicate role assignments
- `@JsonIgnore` on user reference prevents circular serialization

---

### Repository Layer

#### UserRepository Interface

**File**: `src/main/java/org/springframework/samples/petclinic/repository/UserRepository.java`

```java
public interface UserRepository {
    void save(User user) throws DataAccessException;
}
```

**Note**: The repository is minimal - only provides save functionality. No retrieval methods exist; Spring Security handles user lookup directly via JDBC queries.

#### Spring Data JPA Implementation

**File**: `src/main/java/org/springframework/samples/petclinic/repository/springdatajpa/SpringDataUserRepository.java`

```java
@Profile("spring-data-jpa")
public interface SpringDataUserRepository extends UserRepository, Repository<User, Integer> {
}
```

---

### Service Layer

#### UserService Interface

**File**: `src/main/java/org/springframework/samples/petclinic/service/UserService.java`

```java
public interface UserService {
    void saveUser(User user);
}
```

#### UserServiceImpl

**File**: `src/main/java/org/springframework/samples/petclinic/service/UserServiceImpl.java`

```java
@Service
public class UserServiceImpl implements UserService {

    @Autowired
    private UserRepository userRepository;

    @Override
    @Transactional
    public void saveUser(User user) {
        // Validation: User must have at least one role
        if (user.getRoles() == null || user.getRoles().isEmpty()) {
            throw new IllegalArgumentException("User must have at least a role set!");
        }

        // Normalize role names to include ROLE_ prefix
        for (Role role : user.getRoles()) {
            if (!role.getName().startsWith("ROLE_")) {
                role.setName("ROLE_" + role.getName());
            }
            if (role.getUser() == null) {
                role.setUser(user);
            }
        }

        userRepository.save(user);
    }
}
```

**Business Logic**:

- Validates that users have at least one role
- Automatically prefixes role names with `ROLE_` if missing
- Sets bidirectional relationship between User and Role

---

### Security Configuration

#### Configuration Toggle

**File**: `src/main/resources/application.properties`

```properties
# Enable/disable authentication (default: disabled)
petclinic.security.enable=false
```

#### Disabled Security Configuration

**File**: `src/main/java/org/springframework/samples/petclinic/security/DisableSecurityConfig.java`

```java
@Configuration
@ConditionalOnProperty(name = "petclinic.security.enable", havingValue = "false")
public class DisableSecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(authz -> authz.anyRequest().permitAll())
            .csrf().disable();
        return http.build();
    }
}
```

**Behavior**: All requests permitted, CSRF disabled for API usage.

#### Basic Authentication Configuration

**File**: `src/main/java/org/springframework/samples/petclinic/security/BasicAuthenticationConfig.java`

```java
@Configuration
@EnableGlobalMethodSecurity(prePostEnabled = true)
@ConditionalOnProperty(name = "petclinic.security.enable", havingValue = "true")
public class BasicAuthenticationConfig {

    @Autowired
    private DataSource dataSource;

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(authz -> authz.anyRequest().authenticated())
            .httpBasic()
            .and()
            .csrf().disable();
        return http.build();
    }

    @Autowired
    public void configureGlobal(AuthenticationManagerBuilder auth) throws Exception {
        auth
            .jdbcAuthentication()
            .dataSource(dataSource)
            .usersByUsernameQuery("select username,password,enabled from users where username=?")
            .authoritiesByUsernameQuery("select username,role from roles where username=?");
    }
}
```

**Behavior**:

- HTTP Basic authentication required for all endpoints
- User credentials validated against `users` table via JDBC
- Roles loaded from `roles` table for authorization
- CSRF disabled for API usage
- Method-level security enabled via `@PreAuthorize`

#### Roles Constants

**File**: `src/main/java/org/springframework/samples/petclinic/security/Roles.java`

```java
@Component
public class Roles {
    public final String OWNER_ADMIN = "ROLE_OWNER_ADMIN";
    public final String VET_ADMIN = "ROLE_VET_ADMIN";
    public final String ADMIN = "ROLE_ADMIN";
}
```

**Usage in Controllers**:

```java
@PreAuthorize("hasRole(@roles.OWNER_ADMIN)")
public ResponseEntity<List<OwnerDto>> listOwners(String lastName) { ... }

@PreAuthorize("hasRole(@roles.ADMIN)")
public ResponseEntity<UserDto> addUser(UserDto userDto) { ... }
```

---

### API Endpoints

#### POST /api/users

Creates a new user account.

**Authorization**: Requires `ROLE_ADMIN` role

**Request Body**:

```json
{
  "username": "newuser",
  "password": "password123",
  "enabled": true,
  "roles": [{ "name": "OWNER_ADMIN" }]
}
```

**Response**:

- **201 Created**: User created successfully

```json
{
  "username": "newuser",
  "password": "password123",
  "enabled": true,
  "roles": [{ "name": "ROLE_OWNER_ADMIN" }]
}
```

- **400 Bad Request**: Validation error (e.g., no roles specified)
- **401 Unauthorized**: Authentication required (when security enabled)
- **403 Forbidden**: Insufficient permissions (not ADMIN role)

#### Controller Implementation

**File**: `src/main/java/org/springframework/samples/petclinic/rest/controller/UserRestController.java`

```java
@RestController
@CrossOrigin(exposedHeaders = "errors, content-type")
@RequestMapping("api")
public class UserRestController implements UsersApi {

    private final UserService userService;
    private final UserMapper userMapper;

    @PreAuthorize("hasRole(@roles.ADMIN)")
    @Override
    public ResponseEntity<UserDto> addUser(UserDto userDto) {
        HttpHeaders headers = new HttpHeaders();
        User user = userMapper.toUser(userDto);
        this.userService.saveUser(user);
        return new ResponseEntity<>(userMapper.toUserDto(user), headers, HttpStatus.CREATED);
    }
}
```

---

### DTO Mapping

#### UserMapper

**File**: `src/main/java/org/springframework/samples/petclinic/mapper/UserMapper.java`

```java
@Mapper
public interface UserMapper {
    Role toRole(RoleDto roleDto);
    RoleDto toRoleDto(Role role);
    Collection<RoleDto> toRoleDtos(Collection<Role> roles);
    User toUser(UserDto userDto);
    UserDto toUserDto(User user);
    Collection<Role> toRoles(Collection<RoleDto> roleDtos);
}
```

Uses MapStruct for automatic mapping between entities and DTOs.

---

### User Interface Requirements

#### Current State

The frontend currently has **no authentication UI**. Authentication is disabled by default, and there is no:

- Login page
- Logout functionality
- User registration form
- User management screens
- Session handling

When authentication is enabled, API calls would need to include HTTP Basic authentication headers, but the React frontend does not currently support this.

---

## Implementation Phases

### Phase 1: Database Schema - COMPLETED

**Objective**: Create database tables for users and roles

**Files**:

- `src/main/resources/db/hsqldb/initDB.sql`
- `src/main/resources/db/hsqldb/populateDB.sql`
- (Similar files for mysql/ and postgresql/)

**Status**: Tables and seed data exist.

### Phase 2: Entity Layer - COMPLETED

**Objective**: Create JPA entities for User and Role

**Files**:

- `src/main/java/.../model/User.java`
- `src/main/java/.../model/Role.java`

**Status**: Entities fully implemented with relationships.

### Phase 3: Repository Layer - COMPLETED

**Objective**: Create repository for user persistence

**Files**:

- `src/main/java/.../repository/UserRepository.java`
- `src/main/java/.../repository/springdatajpa/SpringDataUserRepository.java`

**Status**: Basic save operation implemented.

### Phase 4: Service Layer - COMPLETED

**Objective**: Create service for user business logic

**Files**:

- `src/main/java/.../service/UserService.java`
- `src/main/java/.../service/UserServiceImpl.java`

**Status**: User creation with role validation implemented.

### Phase 5: Security Configuration - COMPLETED

**Objective**: Configure Spring Security for authentication

**Files**:

- `src/main/java/.../security/BasicAuthenticationConfig.java`
- `src/main/java/.../security/DisableSecurityConfig.java`
- `src/main/java/.../security/Roles.java`

**Status**: Toggleable security with JDBC authentication.

### Phase 6: REST API - COMPLETED

**Objective**: Create user management API endpoint

**Files**:

- `src/main/java/.../rest/controller/UserRestController.java`
- `src/main/java/.../mapper/UserMapper.java`

**Status**: Single endpoint for user creation.

### Phase 7: Frontend Authentication - NOT IMPLEMENTED

**Objective**: Add login UI and session management to React frontend

**Status**: No frontend authentication exists.

---

## Success Criteria

- [x] Users table exists in database schema
- [x] Roles table exists with foreign key to users
- [x] Default admin user is seeded with all roles
- [x] Security can be toggled via application property
- [x] When security disabled, all endpoints accessible
- [x] When security enabled, endpoints require authentication
- [x] Role-based authorization enforced on API endpoints
- [x] New users can be created via POST /api/users
- [x] User creation validates role requirements
- [ ] Frontend login page exists
- [ ] Frontend logout functionality exists
- [ ] Frontend handles authentication headers

---

## Troubleshooting Guide

### Authentication Not Working

**Problem**: API returns 401 even with valid credentials

**Cause**: Password encoding mismatch

**Solution**: Ensure password in database has correct encoder prefix:

- `{noop}password` - No encoding (plain text)
- `{bcrypt}$2a$10$...` - BCrypt encoded

### Role Authorization Failing

**Problem**: API returns 403 for authenticated user

**Cause**: User doesn't have required role

**Solution**: Check roles table for user's role assignments. Role names must include `ROLE_` prefix.

### Security Not Toggling

**Problem**: Security remains enabled/disabled despite property change

**Cause**: Spring conditional beans cached or property not loaded

**Solution**: Ensure `petclinic.security.enable=true|false` in application.properties and restart application.

---

## Future Enhancements

- Add frontend login/logout UI
- Implement JWT token-based authentication
- Add user self-registration
- Add password reset functionality
- Add user profile management API
- Implement refresh tokens
- Add audit logging for authentication events
- Support OAuth2/OIDC integration

---

## Dependencies

### External Dependencies

- Spring Security - Authentication and authorization framework
- Spring Data JPA - Database access

### Internal Dependencies

- DataSource bean - Database connection for JDBC authentication
- UserRepository - User persistence

### Configuration Dependencies

- `petclinic.security.enable` - Property to toggle security

---

## Risks and Mitigation

### Security Risks

- **Risk**: Passwords stored without encoding in development
- **Mitigation**: Use proper password encoding in production; `{noop}` prefix is development only

- **Risk**: HTTP Basic auth transmits credentials in each request
- **Mitigation**: Use HTTPS in production; consider JWT for session-based auth

- **Risk**: No rate limiting on authentication attempts
- **Mitigation**: Add rate limiting or account lockout for production

### User Experience Risks

- **Risk**: No frontend authentication UI
- **Mitigation**: Implement login form before enabling security in production

---

## Current Status

**Last Updated**: January 10, 2026
**Current Phase**: Phase 6 - REST API (Backend Complete)
**Status**: COMPLETED (Backend) / NOT IMPLEMENTED (Frontend)
**Next Steps**: Implement frontend authentication UI if required

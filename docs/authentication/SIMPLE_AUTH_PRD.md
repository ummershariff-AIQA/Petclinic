# Simple Authentication - Technical PRD

<!-- ======================================================================
     DOCUMENT METADATA - DO NOT DELETE OR MODIFY THIS SECTION
     This section must be preserved by all AI agents during updates.
     ====================================================================== -->

| Field             | Value                                    |
| ----------------- | ---------------------------------------- |
| **Created**       | January 19, 2026                         |
| **Version**       | 1.3 - Phase 3 Complete                   |
| **Version Notes** | Phase 3 (Logout) implemented and verified |

<!-- END DOCUMENT METADATA ================================================ -->

---

## Overview

This document outlines the requirements for implementing a simple login/logout flow in the Spring PetClinic ReactJS application. The system will add a login page to the frontend that authenticates users against the existing backend user database, enabling protected API access using HTTP Basic Authentication headers.

**Note**: This is a simplified implementation for development purposes. Security will be enhanced in a future sprint.

---

## Business Requirements

### Authentication

- Users can log in via a login form in the frontend
- Login form collects username and password
- Credentials are validated against the existing users table
- Invalid credentials display an appropriate error message

### Session Management

- Successful login stores credentials in browser localStorage
- All subsequent API calls include Authorization header with credentials
- Logged-in state persists across page refreshes (via localStorage)

### Logout

- Logged-in users see a Logout link instead of Login
- Logout clears stored credentials from localStorage
- After logout, user is returned to unauthenticated state

---

## Technical Requirements

### Backend Confirmation

#### Spring Security Basic Auth

The existing `BasicAuthenticationConfig.java` confirms that when security is enabled (`petclinic.security.enable=true`):

```java
.httpBasic()  // HTTP Basic Auth enabled
```

```java
.jdbcAuthentication()
    .dataSource(dataSource)
    .usersByUsernameQuery("select username,password,enabled from users where username=?")
    .authoritiesByUsernameQuery("select username,role from roles where username=?");
```

**Confirmation**: Spring Security automatically validates the `Authorization: Basic <base64>` header on every request when security is enabled. No additional backend validation code is needed for protected endpoints.

### Database Schema

No schema changes required. Using existing tables:

- `users` - Contains username, password, enabled columns
- `roles` - Contains user role assignments

Default seed data provides: `admin` / `admin` with all roles.

### Repository Layer Changes

#### UserRepository

**File**: `src/main/java/.../repository/UserRepository.java`

Add method to retrieve user by username:

```java
public interface UserRepository {
    void save(User user) throws DataAccessException;
    User findByUsername(String username) throws DataAccessException;  // NEW
}
```

#### SpringDataUserRepository

**File**: `src/main/java/.../repository/springdatajpa/SpringDataUserRepository.java`

Spring Data JPA will auto-implement `findByUsername` based on method naming convention.

### API Endpoints

#### POST /api/auth/login

Validates user credentials and returns success/failure.

**Request Body**:

```json
{
  "username": "admin",
  "password": "admin"
}
```

**Response - Success (200 OK)**:

```json
{
  "username": "admin",
  "message": "Login successful"
}
```

**Response - Invalid Credentials (401 Unauthorized)**:

```json
{
  "message": "Invalid username or password"
}
```

**Note**: This endpoint should be accessible without authentication (permitAll) since users need to log in before they have credentials.

### Security Configuration Changes

#### Update Security Config

The `/api/auth/login` endpoint must be accessible without authentication:

```java
.authorizeHttpRequests((authz) -> authz
    .requestMatchers("/api/auth/login").permitAll()  // Allow login without auth
    .anyRequest().authenticated()
)
```

### Frontend Changes

#### Navigation Menu

**File**: `client/src/components/Menu.tsx`

- Add Login link (when not authenticated)
- Show Logout link (when authenticated)
- Check localStorage for authentication state

#### Login Page

**Route**: `/login`

**Component**: `client/src/components/auth/LoginPage.tsx`

- Form with username and password fields
- Submit button
- Error message display
- On success: store credentials in localStorage, redirect to home

#### Authentication Utility

**File**: `client/src/util/auth.ts`

```typescript
// Store credentials
export const setCredentials = (username: string, password: string) => {
  localStorage.setItem('auth_username', username);
  localStorage.setItem('auth_password', password);
};

// Get credentials
export const getCredentials = (): { username: string; password: string } | null => {
  const username = localStorage.getItem('auth_username');
  const password = localStorage.getItem('auth_password');
  if (username && password) {
    return { username, password };
  }
  return null;
};

// Clear credentials
export const clearCredentials = () => {
  localStorage.removeItem('auth_username');
  localStorage.removeItem('auth_password');
};

// Check if authenticated
export const isAuthenticated = (): boolean => {
  return getCredentials() !== null;
};

// Get Authorization header value
export const getAuthHeader = (): string | null => {
  const creds = getCredentials();
  if (creds) {
    return 'Basic ' + btoa(`${creds.username}:${creds.password}`);
  }
  return null;
};
```

#### Update API Utility

**File**: `client/src/util/index.tsx`

Modify `submitForm` and add a general fetch wrapper to include Authorization header:

```typescript
import { getAuthHeader } from './auth';

export const submitForm = (method: IHttpMethod, path: string, data: any, onSuccess: (status: number, response: any) => void) => {
  const requestUrl = url(path);
  const authHeader = getAuthHeader();

  const headers: any = {
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  };

  if (authHeader) {
    headers['Authorization'] = authHeader;
  }

  const fetchParams = {
    method: method,
    headers: headers,
    body: JSON.stringify(data)
  };

  // ... rest unchanged
};
```

---

## Implementation Phases

### Phase 1: Login Backend - COMPLETED ✓

**Objective**: Create login API endpoint with credential validation

**Status**: VERIFIED - All tests GREEN, manual testing successful

**Tasks**:

1. ✓ Add `findByUsername` method to `UserRepository` interface
2. ✓ Implement `findByUsername` in JDBC and JPA repositories
3. ✓ Create `AuthRestController` with POST `/api/auth/login` endpoint
4. ✓ Create `LoginRequestDto` for request body
5. ✓ Create `LoginResponseDto` for response
6. ✓ Implement credential validation logic (compare passwords with `{noop}` prefix)

**Tests** (TDD approach followed):

1. ✓ `testLoginSuccess` - Valid admin/admin credentials return 200
2. ✓ `testLoginInvalidUsername` - Non-existent username returns 401
3. ✓ `testLoginInvalidPassword` - Wrong password returns 401

**Implementation Details**:

**UserRepository Interface** - `src/main/java/org/springframework/samples/petclinic/repository/UserRepository.java:11`
```java
User findByUsername(String username) throws DataAccessException;
```

**JDBC Implementation** - `src/main/java/org/springframework/samples/petclinic/repository/jdbc/JdbcUserRepositoryImpl.java:59-70`
```java
@Override
public User findByUsername(String username) throws DataAccessException {
    Map<String, Object> params = new HashMap<>();
    params.put("username", username);
    try {
        return this.namedParameterJdbcTemplate.queryForObject(
            "SELECT username, password, enabled FROM users WHERE username=:username",
            params, BeanPropertyRowMapper.newInstance(User.class));
    } catch (EmptyResultDataAccessException ex) {
        return null;
    }
}
```

**JPA Implementation** - `src/main/java/org/springframework/samples/petclinic/repository/jpa/JpaUserRepositoryImpl.java:23-31`
```java
@Override
public User findByUsername(String username) throws DataAccessException {
    try {
        return this.em.find(User.class, username);
    } catch (NoResultException ex) {
        return null;
    }
}
```

**AuthRestController** - `src/main/java/org/springframework/samples/petclinic/rest/controller/AuthRestController.java`
```java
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
        User user = userRepository.findByUsername(loginRequest.getUsername());

        if (user == null || !user.getEnabled()) {
            return new ResponseEntity<>(
                new LoginResponseDto(null, "Invalid username or password"), 
                HttpStatus.UNAUTHORIZED);
        }

        if (user.getPassword().equals("{noop}" + loginRequest.getPassword())) {
            return new ResponseEntity<>(
                new LoginResponseDto(user.getUsername(), "Login successful"), 
                HttpStatus.OK);
        } else {
            return new ResponseEntity<>(
                new LoginResponseDto(null, "Invalid username or password"), 
                HttpStatus.UNAUTHORIZED);
        }
    }
}
```

**DTOs Created**:
- `src/main/java/org/springframework/samples/petclinic/rest/dto/LoginRequestDto.java`
- `src/main/java/org/springframework/samples/petclinic/rest/dto/LoginResponseDto.java`

**Unit Tests** - `src/test/java/org/springframework/samples/petclinic/rest/controller/AuthRestControllerTests.java`

**Manual Verification**:
```bash
curl -X POST http://localhost:9966/petclinic/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin"}'

# Response: {"username":"admin","message":"Login successful"}
```

**Deliverables**:

- ✓ `AuthRestController.java`
- ✓ `LoginRequestDto.java` and `LoginResponseDto.java`
- ✓ Updated `UserRepository.java`
- ✓ Updated `JdbcUserRepositoryImpl.java`
- ✓ Updated `JpaUserRepositoryImpl.java`
- ✓ `AuthRestControllerTests.java`

### Phase 2: Login Frontend - COMPLETED ✓

**Objective**: Add login page and authentication state management

**Status**: VERIFIED - Manual testing successful (happy path, localStorage confirmation)

**Tasks**:

1. ✓ Create `auth.ts` utility with localStorage functions
2. ✓ Create `LoginPage.tsx` component with form
3. ✓ Add `/login` route to router configuration
4. ✓ Update `Menu.tsx` to show Login link
5. ✓ Handle login form submission
6. ✓ Store credentials on successful login
7. ✓ Redirect to home page after login

**Implementation Details**:

**Auth Utility** - `client/src/util/auth.ts`

Complete localStorage-based authentication utility with the following functions:

```typescript
// Store credentials (lines 13-16)
export const setCredentials = (username: string, password: string): void => {
  localStorage.setItem(AUTH_USERNAME_KEY, username);
  localStorage.setItem(AUTH_PASSWORD_KEY, password);
};

// Get credentials (lines 22-30)
export const getCredentials = (): { username: string; password: string } | null => {
  const username = localStorage.getItem(AUTH_USERNAME_KEY);
  const password = localStorage.getItem(AUTH_PASSWORD_KEY);
  if (username && password) {
    return { username, password };
  }
  return null;
};

// Clear credentials for logout (lines 35-38)
export const clearCredentials = (): void => {
  localStorage.removeItem(AUTH_USERNAME_KEY);
  localStorage.removeItem(AUTH_PASSWORD_KEY);
};

// Check authentication state (lines 43-45)
export const isAuthenticated = (): boolean => {
  return getCredentials() !== null;
};

// Get username (lines 51-54)
export const getUsername = (): string | null => {
  const creds = getCredentials();
  return creds ? creds.username : null;
};

// Get Base64 Authorization header (lines 60-67)
export const getAuthHeader = (): string | null => {
  const creds = getCredentials();
  if (creds) {
    return 'Basic ' + btoa(`${creds.username}:${creds.password}`);
  }
  return null;
};
```

**Login Page Component** - `client/src/components/auth/LoginPage.tsx`

React class component with:
- State management for username, password, error, isSubmitting
- Form validation (empty field check)
- API call to `POST /api/auth/login`
- Error message display using Bootstrap alert
- Credential storage on success via `setCredentials()`
- Router redirect to home page on success

Key implementation (lines 44-66):
```typescript
onSubmit(event) {
  event.preventDefault();
  const { username, password } = this.state;

  if (!username.trim() || !password.trim()) {
    this.setState({ error: 'Please enter both username and password' });
    return;
  }

  this.setState({ isSubmitting: true, error: null });

  submitForm('POST', 'api/auth/login', { username, password }, (status, response) => {
    this.setState({ isSubmitting: false });

    if (status === 200) {
      setCredentials(username, password);
      this.context.router.push({ pathname: '/' });
    } else {
      this.setState({ error: response.message || 'Invalid username or password' });
    }
  });
}
```

**Route Configuration** - `client/src/configureRoutes.tsx:16,25`

```typescript
import LoginPage from './components/auth/LoginPage';
// ...
<Route path='/login' component={LoginPage} />
```

**Menu Component** - `client/src/components/Menu.tsx`

Updated to check authentication state and conditionally render Login link or username display:

```typescript
import { isAuthenticated, getUsername } from '../util/auth';
// ...
const authenticated = isAuthenticated();
const username = getUsername();
// ...
{!authenticated && (
  <MenuItem active={name === '/login'} url='/login' title='login'>
    <span className='glyphicon glyphicon-log-in' aria-hidden='true'></span>&nbsp;
    <span>Login</span>
  </MenuItem>
)}

{authenticated && (
  <li>
    <span className='navbar-text'>
      <span className='glyphicon glyphicon-user' aria-hidden='true'></span>&nbsp;
      {username}
    </span>
  </li>
)}
```

**Manual Verification**:
- ✓ Login link appears in navigation bar
- ✓ Click Login navigates to `/login` page
- ✓ Login form displays with username/password fields
- ✓ Successful login with admin/admin redirects to home
- ✓ localStorage contains `auth_username` and `auth_password` after login
- ✓ Username displayed in nav bar after login

**Deliverables**:

- ✓ `client/src/util/auth.ts`
- ✓ `client/src/components/auth/LoginPage.tsx`
- ✓ Updated `client/src/components/Menu.tsx`
- ✓ Updated `client/src/configureRoutes.tsx`

### Phase 3: Logout - COMPLETED ✓

**Objective**: Implement logout functionality

**Status**: VERIFIED - Manual testing successful (logout clears credentials, redirects to home, Login reappears)

**Tasks**:

1. ✓ Update `Menu.tsx` to show Logout when authenticated
2. ✓ Implement logout click handler that clears localStorage
3. ✓ Redirect to home page after logout
4. ✓ Verify Login link reappears after logout

**Implementation Details**:

**Menu Component Updates** - `client/src/components/Menu.tsx`

Added import for `clearCredentials`:
```typescript
import { isAuthenticated, getUsername, clearCredentials } from '../util/auth';
```

Added logout handler (lines 10-15):
```typescript
const handleLogout = (event: React.MouseEvent<HTMLAnchorElement>) => {
  event.preventDefault();
  clearCredentials();
  // Redirect to home page and force refresh to update auth state
  window.location.href = '/';
};
```

Added Logout link that appears when authenticated (lines 70-77):
```typescript
{authenticated && (
  <li>
    <a href='#' onClick={handleLogout} title='logout'>
      <span className='glyphicon glyphicon-log-out' aria-hidden='true'></span>&nbsp;
      <span>Logout</span>
    </a>
  </li>
)}
```

**Manual Verification**:
- ✓ Logout link appears in nav bar when authenticated (alongside username)
- ✓ Clicking Logout clears localStorage credentials
- ✓ Redirects to home page after logout
- ✓ Login link reappears in nav bar after logout
- ✓ Invalid password shows error message (verified during testing)

**Deliverables**:

- ✓ Updated `client/src/components/Menu.tsx` with logout functionality

### Phase 4: API Authorization Headers - PLANNED

**Objective**: Include Authorization header in all API calls so protected routes work

**Tasks**:

1. Update `submitForm` in `util/index.tsx` to include Authorization header
2. Update any direct `fetch` calls to include Authorization header
3. Enable security on backend (`petclinic.security.enable=true`)
4. Test that protected endpoints work with logged-in user
5. Verify that requests without Authorization header are rejected (401)

**Deliverables**:

- Updated `client/src/util/index.tsx`
- Backend security enabled
- Verified protected routes require authorization

---

## Success Criteria

- [x] Login page accessible at `/login`
- [x] Login link visible in navigation when not authenticated
- [x] User can log in with admin/admin credentials
- [x] Invalid username shows error message
- [x] Invalid password shows error message
- [x] Credentials stored in localStorage after successful login
- [x] Login link changes to Logout after successful login
- [ ] Authorization header included in API requests when logged in
- [x] Logout clears localStorage
- [x] Logout link changes back to Login after logout
- [ ] Protected API endpoints work with Authorization header

---

## Testing Requirements

### Backend Tests (TDD)

**File**: `src/test/java/.../rest/controller/AuthRestControllerTests.java`

```java
@Test
void testLoginSuccess() throws Exception {
    // POST /api/auth/login with valid credentials
    // Expect: 200 OK with success response
}

@Test
void testLoginInvalidUsername() throws Exception {
    // POST /api/auth/login with non-existent username
    // Expect: 401 Unauthorized
}

@Test
void testLoginInvalidPassword() throws Exception {
    // POST /api/auth/login with wrong password
    // Expect: 401 Unauthorized
}
```

---

## Dependencies

### Internal Dependencies

- Existing `users` and `roles` tables
- Existing `User` and `Role` entities
- Spring Security configuration

### External Dependencies

- None (using built-in browser localStorage)

---

## Risks and Mitigation

### Security Risks

- **Risk**: Credentials stored in plain text in localStorage
- **Mitigation**: This is acknowledged as temporary. Future sprint will implement JWT tokens or session-based auth.

- **Risk**: Password transmitted in request body
- **Mitigation**: Use HTTPS in production. Consider moving to standard Basic Auth header in future.

### User Experience Risks

- **Risk**: User must re-login after localStorage is cleared
- **Mitigation**: Acceptable for MVP. Session persistence will be improved in future sprint.

---

## Future Enhancements

- Replace localStorage with secure HTTP-only cookies
- Implement JWT token-based authentication
- Add "Remember Me" functionality
- Add password reset flow
- Add user registration
- Add session timeout handling

---

## Current Status

**Last Updated**: January 19, 2026
**Current Phase**: Phase 4 - API Authorization Headers
**Status**: Phases 1-3 COMPLETED, Phase 4 PENDING
**Completed Phases**: 
- Phase 1 (Login Backend) - All tests green, manual verification passed
- Phase 2 (Login Frontend) - Manual verification passed (happy path, localStorage confirmed)
- Phase 3 (Logout) - Manual verification passed (logout clears credentials, Login reappears)
**Next Steps**: Update API utility to include Authorization header in requests


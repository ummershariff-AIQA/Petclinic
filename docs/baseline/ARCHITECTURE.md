# Spring PetClinic ReactJS - Architecture Overview

<!-- ======================================================================
     DOCUMENT METADATA - DO NOT DELETE OR MODIFY THIS SECTION
     This section must be preserved by all AI agents during updates.
     ====================================================================== -->

| Field             | Value                               |
| ----------------- | ----------------------------------- |
| **Created**       | January 10, 2026                    |
| **Version**       | 1.0 - Initial                       |
| **Version Notes** | Baseline architecture documentation |

<!-- END DOCUMENT METADATA ================================================ -->

---

## Overview

The Spring PetClinic ReactJS application is a full-stack web application demonstrating a veterinary clinic management system. It consists of a Spring Boot backend (Java) providing REST APIs and a React frontend (TypeScript) for the user interface.

**Technology Stack:**

- **Backend**: Spring Boot 3.x, Java 17+, JPA/Hibernate
- **Frontend**: React 15, TypeScript, Webpack 5
- **Database**: HSQLDB (in-memory, default), MySQL, PostgreSQL (configurable)

---

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           REACT FRONTEND                                 │
│                         (localhost:4444)                                 │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │  Components: Owners | Pets | Vets | Visits | Forms              │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                              │ HTTP (fetch API)                          │
└──────────────────────────────┼──────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        SPRING BOOT BACKEND                               │
│                    (localhost:9966/petclinic)                            │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                    REST Controllers (/api/*)                     │    │
│  │   Owners | Pets | Vets | Visits | PetTypes | Specialties        │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                              │                                           │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                      Service Layer                               │    │
│  │                     (ClinicService)                              │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                              │                                           │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                    Repository Layer                              │    │
│  │          JDBC | JPA | Spring Data JPA (configurable)            │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                              │                                           │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │                    Security Layer                                │    │
│  │      Basic Auth (optional) | Role-Based Access Control          │    │
│  └─────────────────────────────────────────────────────────────────┘    │
└──────────────────────────────┼──────────────────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                           DATABASE                                       │
│              HSQLDB (default) | MySQL | PostgreSQL                      │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │  Tables: owners | pets | types | visits | vets | specialties    │    │
│  │          vet_specialties | users | roles                        │    │
│  └─────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 1. Database Layer

### 1.1 Schema Overview

The application uses a relational database with the following tables:

| Table             | Description                          |
| ----------------- | ------------------------------------ |
| `owners`          | Pet owner information                |
| `pets`            | Pets belonging to owners             |
| `types`           | Pet types (cat, dog, bird, etc.)     |
| `visits`          | Veterinary visit records             |
| `vets`            | Veterinarian information             |
| `specialties`     | Vet specialties (radiology, surgery) |
| `vet_specialties` | Many-to-many: vets to specialties    |
| `users`           | Authentication users                 |
| `roles`           | User roles for authorization         |

### 1.2 Entity Relationships

```
owners (1) ──────< (N) pets (N) >────── (1) types
                        │
                        │ (1)
                        ▼
                   (N) visits

vets (N) >──────< (N) specialties
        (via vet_specialties)

users (1) ──────< (N) roles
```

### 1.3 Database Configuration

**Location**: `src/main/resources/application.properties`

```properties
# Active profile determines database
spring.profiles.active=hsqldb,spring-data-jpa

# Server configuration
server.port=9966
server.servlet.context-path=/petclinic/
```

**Supported Databases**:

- `hsqldb` - In-memory database (default, no setup required)
- `mysql` - MySQL database
- `postgresql` - PostgreSQL database

**Schema Files**: `src/main/resources/db/{database}/`

- `initDB.sql` - Creates tables and indexes
- `populateDB.sql` - Seeds sample data

### 1.4 Sample Data

The application comes pre-seeded with:

- 10 pet owners
- 13 pets (various types)
- 6 veterinarians
- 3 specialties
- 4 visit records
- 1 admin user (username: `admin`, password: `admin`)

---

## 2. Entity Layer (JPA)

### 2.1 Entity Hierarchy

**Location**: `src/main/java/org/springframework/samples/petclinic/model/`

```
BaseEntity (id: Integer)
    │
    ├── NamedEntity (name: String)
    │       │
    │       ├── PetType
    │       └── Specialty
    │
    └── Person (firstName, lastName)
            │
            ├── Owner (address, city, telephone, pets)
            └── Vet (specialties)

Pet (name, birthDate, type, owner, visits)
Visit (date, description, pet)
User (username, password, enabled, roles)
Role (username, role)
```

### 2.2 Key Entities

#### Owner Entity

**File**: `model/Owner.java`

```java
@Entity
@Table(name = "owners")
public class Owner extends Person {
    @Column(name = "address")
    @NotEmpty
    private String address;

    @Column(name = "city")
    @NotEmpty
    private String city;

    @Column(name = "telephone")
    @NotEmpty
    @Digits(fraction = 0, integer = 10)
    private String telephone;

    @OneToMany(cascade = CascadeType.ALL, mappedBy = "owner", fetch = FetchType.EAGER)
    private Set<Pet> pets;
}
```

### 2.3 Validation

Entities use Jakarta Bean Validation annotations:

- `@NotEmpty` - Required fields
- `@Digits` - Numeric format validation
- `@Size` - Length constraints

---

## 3. Repository Layer

### 3.1 Repository Interfaces

**Location**: `src/main/java/org/springframework/samples/petclinic/repository/`

| Interface             | Description                 |
| --------------------- | --------------------------- |
| `OwnerRepository`     | Owner CRUD operations       |
| `PetRepository`       | Pet CRUD operations         |
| `PetTypeRepository`   | Pet type lookups            |
| `VetRepository`       | Veterinarian operations     |
| `VisitRepository`     | Visit record operations     |
| `SpecialtyRepository` | Specialty lookups           |
| `UserRepository`      | User authentication queries |

### 3.2 Repository Implementations

The application provides three repository implementation strategies (configured via Spring profiles):

| Profile           | Package                     | Technology           |
| ----------------- | --------------------------- | -------------------- |
| `jdbc`            | `repository/jdbc/`          | Spring JDBC Template |
| `jpa`             | `repository/jpa/`           | JPA EntityManager    |
| `spring-data-jpa` | `repository/springdatajpa/` | Spring Data JPA      |

**Default**: `spring-data-jpa`

### 3.3 Spring Data JPA Example

**File**: `repository/springdatajpa/SpringDataOwnerRepository.java`

```java
public interface SpringDataOwnerRepository extends
    OwnerRepository, Repository<Owner, Integer> {

    @Override
    @Query("SELECT DISTINCT owner FROM Owner owner
            LEFT JOIN FETCH owner.pets
            WHERE owner.lastName LIKE :lastName%")
    Collection<Owner> findByLastName(@Param("lastName") String lastName);
}
```

---

## 4. Service Layer

### 4.1 ClinicService Interface

**Location**: `src/main/java/org/springframework/samples/petclinic/service/`

The `ClinicService` acts as a **facade** providing a single entry point for all business operations:

```java
public interface ClinicService {
    // Pet operations
    Pet findPetById(int id);
    Collection<Pet> findAllPets();
    void savePet(Pet pet);
    void deletePet(Pet pet);

    // Owner operations
    Owner findOwnerById(int id);
    Collection<Owner> findAllOwners();
    Collection<Owner> findOwnerByLastName(String lastName);
    void saveOwner(Owner owner);
    void deleteOwner(Owner owner);

    // Vet operations
    Collection<Vet> findVets();
    Collection<Vet> findAllVets();
    void saveVet(Vet vet);
    void deleteVet(Vet vet);

    // Visit operations
    Collection<Visit> findVisitsByPetId(int petId);
    void saveVisit(Visit visit);
    void deleteVisit(Visit visit);

    // Type/Specialty lookups
    Collection<PetType> findAllPetTypes();
    Collection<Specialty> findAllSpecialties();
}
```

### 4.2 Implementation

**File**: `service/ClinicServiceImpl.java`

- Annotated with `@Service` for Spring component scanning
- Uses `@Transactional` for database transaction management
- Injects all repositories via constructor

---

## 5. REST API Layer

### 5.1 API Configuration

**Base URL**: `http://localhost:9966/petclinic/api`

**OpenAPI Specification**: `src/main/resources/openapi.yml`

### 5.2 REST Controllers

**Location**: `src/main/java/org/springframework/samples/petclinic/rest/controller/`

| Controller                | Base Path          | Operations                |
| ------------------------- | ------------------ | ------------------------- |
| `OwnerRestController`     | `/api/owners`      | CRUD for owners, add pets |
| `PetRestController`       | `/api/pets`        | CRUD for pets             |
| `VetRestController`       | `/api/vets`        | CRUD for veterinarians    |
| `VisitRestController`     | `/api/visits`      | CRUD for visits           |
| `PetTypeRestController`   | `/api/pettypes`    | Pet type lookups          |
| `SpecialtyRestController` | `/api/specialties` | Specialty management      |
| `UserRestController`      | `/api/users`       | User management           |

### 5.3 API Endpoints

#### Owners API

| Method | Endpoint                                    | Description         |
| ------ | ------------------------------------------- | ------------------- |
| GET    | `/api/owners`                               | List all owners     |
| GET    | `/api/owners?lastName={name}`               | Search by last name |
| GET    | `/api/owners/{ownerId}`                     | Get owner by ID     |
| POST   | `/api/owners`                               | Create new owner    |
| PUT    | `/api/owners/{ownerId}`                     | Update owner        |
| DELETE | `/api/owners/{ownerId}`                     | Delete owner        |
| POST   | `/api/owners/{ownerId}/pets`                | Add pet to owner    |
| POST   | `/api/owners/{ownerId}/pets/{petId}/visits` | Add visit           |

#### Pets API

| Method | Endpoint            | Description   |
| ------ | ------------------- | ------------- |
| GET    | `/api/pets`         | List all pets |
| GET    | `/api/pets/{petId}` | Get pet by ID |
| POST   | `/api/pets`         | Create pet    |
| PUT    | `/api/pets/{petId}` | Update pet    |
| DELETE | `/api/pets/{petId}` | Delete pet    |

#### Vets API

| Method | Endpoint            | Description   |
| ------ | ------------------- | ------------- |
| GET    | `/api/vets`         | List all vets |
| GET    | `/api/vets/{vetId}` | Get vet by ID |
| POST   | `/api/vets`         | Create vet    |
| PUT    | `/api/vets/{vetId}` | Update vet    |
| DELETE | `/api/vets/{vetId}` | Delete vet    |

#### Other APIs

| Method | Endpoint           | Description          |
| ------ | ------------------ | -------------------- |
| GET    | `/api/pettypes`    | List all pet types   |
| GET    | `/api/specialties` | List all specialties |
| GET    | `/api/visits`      | List all visits      |

### 5.4 DTO Mapping

**Location**: `src/main/java/org/springframework/samples/petclinic/mapper/`

The application uses MapStruct-style mappers to convert between:

- JPA Entities (internal)
- DTOs (API response/request objects)

Example mappers: `OwnerMapper`, `PetMapper`, `VetMapper`, `VisitMapper`

---

## 6. Authentication & Security

### 6.1 Security Configuration

**Location**: `src/main/java/org/springframework/samples/petclinic/security/`

**Configuration Toggle**: `application.properties`

```properties
# Enable/disable authentication (default: disabled)
petclinic.security.enable=false
```

### 6.2 Security Modes

#### Disabled Security (Default)

**File**: `DisableSecurityConfig.java`

```java
@Configuration
@ConditionalOnProperty(name = "petclinic.security.enable", havingValue = "false")
public class DisableSecurityConfig {
    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) {
        http.authorizeHttpRequests(authz -> authz.anyRequest().permitAll())
            .csrf().disable();
        return http.build();
    }
}
```

#### Basic Authentication (Enabled)

**File**: `BasicAuthenticationConfig.java`

```java
@Configuration
@ConditionalOnProperty(name = "petclinic.security.enable", havingValue = "true")
public class BasicAuthenticationConfig {
    // JDBC-based authentication against users/roles tables
    // HTTP Basic authentication
    // CSRF disabled (for API usage)
}
```

### 6.3 Role-Based Access Control

**File**: `security/Roles.java`

```java
@Component
public class Roles {
    public final String OWNER_ADMIN = "ROLE_OWNER_ADMIN";
    public final String VET_ADMIN = "ROLE_VET_ADMIN";
    public final String ADMIN = "ROLE_ADMIN";
}
```

### 6.4 Method-Level Security

Controllers use `@PreAuthorize` annotations:

```java
@PreAuthorize("hasRole(@roles.OWNER_ADMIN)")
public ResponseEntity<List<OwnerDto>> listOwners(String lastName) {
    // Only accessible with OWNER_ADMIN role
}
```

### 6.5 Default Credentials

When security is enabled:

- **Username**: `admin`
- **Password**: `admin`
- **Roles**: `ROLE_OWNER_ADMIN`, `ROLE_VET_ADMIN`, `ROLE_ADMIN`

---

## 7. React Frontend

### 7.1 Project Structure

**Location**: `/client/`

```
client/
├── public/                    # Static assets
│   ├── index.html            # HTML entry point
│   └── images/               # Image assets
├── src/
│   ├── main.tsx              # Application entry point
│   ├── Root.tsx              # Router wrapper
│   ├── configureRoutes.tsx   # Route definitions
│   ├── components/           # React components
│   │   ├── App.tsx          # Main layout component
│   │   ├── Menu.tsx         # Navigation menu
│   │   ├── WelcomePage.tsx  # Home page
│   │   ├── owners/          # Owner management
│   │   ├── pets/            # Pet management
│   │   ├── vets/            # Veterinarian list
│   │   ├── visits/          # Visit management
│   │   └── form/            # Reusable form components
│   ├── styles/               # LESS stylesheets
│   └── types/                # TypeScript definitions
├── package.json
├── webpack.config.js
└── tsconfig.json
```

### 7.2 Component Hierarchy

```
App (layout wrapper)
├── Menu (navigation)
└── [Page Component]
    ├── WelcomePage
    ├── FindOwnersPage
    │   └── OwnersTable
    ├── OwnersPage (owner detail)
    │   ├── OwnerInformation
    │   └── PetsTable
    ├── NewOwnerPage / EditOwnerPage
    │   └── OwnerEditor
    ├── NewPetPage / EditPetPage
    │   └── PetEditor
    ├── VisitsPage
    │   └── PetDetails
    ├── VetsPage
    ├── ErrorPage
    └── NotFoundPage
```

### 7.3 Routing

**File**: `src/configureRoutes.tsx`

| Route                                     | Component      |
| ----------------------------------------- | -------------- |
| `/`                                       | WelcomePage    |
| `/owners/list`                            | FindOwnersPage |
| `/owners/new`                             | NewOwnerPage   |
| `/owners/:ownerId`                        | OwnersPage     |
| `/owners/:ownerId/edit`                   | EditOwnerPage  |
| `/owners/:ownerId/pets/new`               | NewPetPage     |
| `/owners/:ownerId/pets/:petId/edit`       | EditPetPage    |
| `/owners/:ownerId/pets/:petId/visits/new` | VisitsPage     |
| `/vets`                                   | VetsPage       |
| `/error`                                  | ErrorPage      |
| `*`                                       | NotFoundPage   |

### 7.4 API Communication

The frontend uses the native `fetch` API to communicate with the backend:

**File**: `src/util/index.tsx`

```typescript
// API URL configured in webpack
declare var __API_SERVER_URL__: string;

export const url = (path: string) => `${__API_SERVER_URL__}/${path}`;
```

**Webpack Configuration**:

```javascript
new webpack.DefinePlugin({
  __API_SERVER_URL__: JSON.stringify("http://localhost:9966/petclinic"),
});
```

### 7.5 Form Components

**Location**: `src/components/form/`

| Component            | Purpose                           |
| -------------------- | --------------------------------- |
| `Input.tsx`          | Text input with validation        |
| `SelectInput.tsx`    | Dropdown select                   |
| `DateInput.tsx`      | Date picker (react-datepicker)    |
| `FieldFeedbackPanel` | Validation error display          |
| `Constraints.ts`     | Validation constraint definitions |

### 7.6 Key Dependencies

| Package          | Version | Purpose               |
| ---------------- | ------- | --------------------- |
| react            | 15.x    | UI library            |
| react-dom        | 15.x    | DOM rendering         |
| react-router     | 2.x     | Client-side routing   |
| react-datepicker | 0.29.x  | Date picker component |
| bootstrap        | 3.x     | CSS framework         |
| moment           | 2.x     | Date formatting       |
| whatwg-fetch     | 1.x     | Fetch polyfill        |

---

## 8. Build & Configuration

### 8.1 Backend (Maven)

**Build**: `./mvnw spring-boot:run`
**Package**: `./mvnw package`

### 8.2 Frontend (npm)

**Install**: `cd client && npm install`
**Development**: `PORT=4444 npm start`
**Production Build**: `npm run build:prod`

### 8.3 Configuration Files

| File                       | Purpose                       |
| -------------------------- | ----------------------------- |
| `pom.xml`                  | Maven dependencies            |
| `application.properties`   | Spring Boot configuration     |
| `client/package.json`      | npm dependencies              |
| `client/webpack.config.js` | Webpack bundler configuration |
| `client/tsconfig.json`     | TypeScript configuration      |
| `openapi.yml`              | API specification             |

---

## Current Status

**Last Updated**: January 10, 2026
**Status**: Baseline documented - Application is functional

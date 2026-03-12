# Visits Management - Baseline Technical PRD

<!-- ======================================================================
     DOCUMENT METADATA - DO NOT DELETE OR MODIFY THIS SECTION
     This section must be preserved by all AI agents during updates.
     ====================================================================== -->

| Field             | Value                                       |
| ----------------- | ------------------------------------------- |
| **Created**       | January 10, 2026                            |
| **Version**       | 1.0 - Initial                               |
| **Version Notes** | Baseline documentation of visits management |

<!-- END DOCUMENT METADATA ================================================ -->

---

## Overview

This document describes the existing visit management system in the Spring PetClinic ReactJS application. Visits represent veterinary appointments for pets, recording the date and description of each visit. The system supports creating, viewing, updating, and deleting visit records.

---

## Business Requirements

### Visit Management

- Users can add visits for their pets
- Users can view past visits on the owner/pet detail page
- Administrators can update and delete visits via API
- Each visit records the date and a description of the treatment

### Visit Data

- Each visit has a date and description
- Each visit belongs to exactly one pet
- Visits are displayed in reverse chronological order

---

## Technical Requirements

### Database Schema

**Note**: This application does not use a database migration framework (no Flyway or Liquibase). Schema changes are managed via plain SQL scripts.

#### Visits Table

```sql
CREATE TABLE visits (
  id          INTEGER IDENTITY PRIMARY KEY,
  pet_id      INTEGER,
  visit_date  DATE,
  description VARCHAR(255)
);

ALTER TABLE visits ADD CONSTRAINT fk_visits_pets
  FOREIGN KEY (pet_id) REFERENCES pets (id);

CREATE INDEX visits_pet_id ON visits (pet_id);
```

| Column        | Type         | Constraints           | Description             |
| ------------- | ------------ | --------------------- | ----------------------- |
| `id`          | INTEGER      | PRIMARY KEY, IDENTITY | Auto-generated visit ID |
| `pet_id`      | INTEGER      | FK -> pets(id)        | Reference to pet        |
| `visit_date`  | DATE         |                       | Date of the visit       |
| `description` | VARCHAR(255) |                       | Treatment description   |

**Indexes**:

- `visits_pet_id` - Optimizes lookups by pet

#### Entity Relationships

```
owners (1) ─────< (N) pets (1) ─────< (N) visits
           owner_id         pet_id
```

#### Seed Data

**Visits** (4 total):

```sql
INSERT INTO visits VALUES (1, 7, '2013-01-01', 'rabies shot');
INSERT INTO visits VALUES (2, 8, '2013-01-02', 'rabies shot');
INSERT INTO visits VALUES (3, 8, '2013-01-03', 'neutered');
INSERT INTO visits VALUES (4, 7, '2013-01-04', 'spayed');
```

---

### Entity Layer (JPA)

#### Entity Hierarchy

```
BaseEntity (id: Integer)
    └── Visit (date, description, pet)
```

#### Visit Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/Visit.java`

```java
@Entity
@Table(name = "visits")
public class Visit extends BaseEntity {

    @Column(name = "visit_date", columnDefinition = "DATE")
    private LocalDate date;

    @NotEmpty
    @Column(name = "description")
    private String description;

    @ManyToOne
    @JoinColumn(name = "pet_id")
    private Pet pet;

    // Constructor sets date to current date
    public Visit() {
        this.date = LocalDate.now();
    }
}
```

**Relationships**:

- `@ManyToOne` with `Pet` - Each visit belongs to one pet

**Validation**:

- `@NotEmpty` on description - Required field

#### Pet Entity (Inverse Side)

**File**: `src/main/java/org/springframework/samples/petclinic/model/Pet.java`

```java
@OneToMany(cascade = CascadeType.ALL, mappedBy = "pet", fetch = FetchType.EAGER)
private Set<Visit> visits;

public void addVisit(Visit visit) {
    getVisitsInternal().add(visit);
    visit.setPet(this);
}
```

**Cascade Behavior**:

- `CascadeType.ALL` - Deleting a pet deletes all its visits
- Visits are eagerly fetched with the pet

---

### Repository Layer

#### VisitRepository Interface

**File**: `src/main/java/org/springframework/samples/petclinic/repository/VisitRepository.java`

```java
public interface VisitRepository {
    void save(Visit visit) throws DataAccessException;
    List<Visit> findByPetId(Integer petId);
    Visit findById(int id) throws DataAccessException;
    Collection<Visit> findAll() throws DataAccessException;
    void delete(Visit visit) throws DataAccessException;
}
```

| Method        | Description              |
| ------------- | ------------------------ |
| `save`        | Insert or update visit   |
| `findByPetId` | Get all visits for a pet |
| `findById`    | Get visit by ID          |
| `findAll`     | Get all visits           |
| `delete`      | Remove visit             |

---

### Service Layer

Visits are managed through the `ClinicService` facade.

**File**: `src/main/java/org/springframework/samples/petclinic/service/ClinicService.java`

```java
public interface ClinicService {
    Visit findVisitById(int visitId) throws DataAccessException;
    Collection<Visit> findAllVisits() throws DataAccessException;
    void saveVisit(Visit visit) throws DataAccessException;
    void deleteVisit(Visit visit) throws DataAccessException;
    List<Visit> findVisitsByPetId(int petId);
}
```

---

### API Endpoints

**Base URL**: `http://localhost:9966/petclinic/api`

**Authorization**: All visit endpoints require `ROLE_OWNER_ADMIN` when security is enabled.

#### GET /api/visits

Lists all visits.

**Response**:

- **200 OK**: Array of visits

```json
[
  {
    "id": 1,
    "date": "2013-01-01",
    "description": "rabies shot",
    "petId": 7
  }
]
```

- **404 Not Found**: No visits exist

#### GET /api/visits/{visitId}

Retrieves a single visit by ID.

**Response**:

- **200 OK**: Visit object
- **404 Not Found**: Visit does not exist

#### POST /api/visits

Creates a new visit.

**Request Body**:

```json
{
  "date": "2026-01-10",
  "description": "Annual checkup",
  "petId": 1
}
```

**Response**:

- **201 Created**: Created visit with Location header

#### PUT /api/visits/{visitId}

Updates an existing visit.

**Request Body**:

```json
{
  "date": "2026-01-10",
  "description": "Updated description"
}
```

**Response**:

- **204 No Content**: Update successful
- **404 Not Found**: Visit does not exist

#### DELETE /api/visits/{visitId}

Deletes a visit.

**Response**:

- **204 No Content**: Delete successful
- **404 Not Found**: Visit does not exist

---

### Nested Visit Endpoints (Owner/Pet Context)

#### POST /api/owners/{ownerId}/pets/{petId}/visits

Creates a new visit for a specific pet (via OwnerRestController).

**Request Body**:

```json
{
  "date": "2026-01-10",
  "description": "Vaccination"
}
```

**Response**:

- **204 No Content**: Visit created (redirects back to owner page)

---

### DTO Mapping

**File**: `src/main/java/org/springframework/samples/petclinic/mapper/VisitMapper.java`

```java
@Mapper(uses = PetMapper.class)
public interface VisitMapper {
    Visit toVisit(VisitDto visitDto);
    Visit toVisit(VisitFieldsDto visitFieldsDto);

    @Mapping(source = "pet.id", target = "petId")
    VisitDto toVisitDto(Visit visit);

    Collection<VisitDto> toVisitsDto(Collection<Visit> visits);
}
```

---

### User Interface

#### Frontend Routes

| Route                                     | Component  | Description    |
| ----------------------------------------- | ---------- | -------------- |
| `/owners/:ownerId/pets/:petId/visits/new` | VisitsPage | Add visit form |

**Note**: Existing visits are displayed on the owner detail page (`/owners/:ownerId`) via `VisitsTable` component.

#### Components

**Location**: `client/src/components/visits/`

| Component    | File           | Purpose            |
| ------------ | -------------- | ------------------ |
| `VisitsPage` | VisitsPage.tsx | Add new visit form |
| `PetDetails` | PetDetails.tsx | Pet info display   |

**Location**: `client/src/components/owners/`

| Component     | File            | Purpose                |
| ------------- | --------------- | ---------------------- |
| `VisitsTable` | VisitsTable.tsx | Display visits for pet |

#### TypeScript Interfaces

**File**: `client/src/types/index.ts`

```typescript
export interface IVisit {
  id: number;
  isNew?: boolean;
  date: Date;
  description: string;
}
```

#### Form Fields

**File**: `client/src/components/visits/VisitsPage.tsx`

| Field       | Type       | Validation | Error Message |
| ----------- | ---------- | ---------- | ------------- |
| date        | DateInput  | None       | N/A           |
| description | Text Input | NotEmpty   | Required      |

#### Component Flow

1. User navigates to `/owners/:ownerId/pets/:petId/visits/new`
2. `VisitsPage` fetches owner data (includes pet info)
3. Displays pet details via `PetDetails` component
4. Shows form with date picker and description input
5. On submit, POSTs to `/api/owners/{ownerId}/pets/{petId}/visits`
6. Redirects back to owner detail page on success

#### API Calls

| Action       | Method | Endpoint                                    |
| ------------ | ------ | ------------------------------------------- |
| Load owner   | GET    | `/api/owner/{ownerId}`                      |
| Create visit | POST   | `/api/owners/{ownerId}/pets/{petId}/visits` |

---

## Implementation Phases

### Phase 1: Database Schema - COMPLETED

**Files**:

- `src/main/resources/db/hsqldb/initDB.sql`
- `src/main/resources/db/hsqldb/populateDB.sql`

### Phase 2: Entity Layer - COMPLETED

**Files**:

- `src/main/java/.../model/BaseEntity.java`
- `src/main/java/.../model/Visit.java`
- `src/main/java/.../model/Pet.java` (inverse side)

### Phase 3: Repository Layer - COMPLETED

**Files**:

- `src/main/java/.../repository/VisitRepository.java`
- `src/main/java/.../repository/springdatajpa/SpringDataVisitRepository.java`

### Phase 4: Service Layer - COMPLETED

**Files**:

- `src/main/java/.../service/ClinicService.java`
- `src/main/java/.../service/ClinicServiceImpl.java`

### Phase 5: REST API - COMPLETED

**Files**:

- `src/main/java/.../rest/controller/VisitRestController.java`
- `src/main/java/.../rest/controller/OwnerRestController.java` (nested endpoint)
- `src/main/java/.../mapper/VisitMapper.java`

### Phase 6: Frontend - COMPLETED

**Files**:

- `client/src/components/visits/VisitsPage.tsx`
- `client/src/components/visits/PetDetails.tsx`
- `client/src/components/owners/VisitsTable.tsx`

---

## Success Criteria

- [x] Visits table exists in database schema
- [x] Foreign key relationship to pets table
- [x] Visit entity with pet relationship
- [x] Repository with CRUD operations
- [x] REST API endpoints for visits
- [x] Nested visit creation under owner/pet
- [x] Frontend add visit form
- [x] Visits displayed on owner detail page
- [ ] Edit visit from frontend (no UI exists)
- [ ] Delete visit from frontend (no UI exists)

---

## Dependencies

### Internal Dependencies

- **Pet Entity** - Visit belongs to pet
- **Owner Entity** - Accessed through pet for display
- **ClinicService** - Shared service facade

---

## Current Status

**Last Updated**: January 10, 2026
**Status**: COMPLETED

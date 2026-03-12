# Veterinarians Management - Baseline Technical PRD

<!-- ======================================================================
     DOCUMENT METADATA - DO NOT DELETE OR MODIFY THIS SECTION
     This section must be preserved by all AI agents during updates.
     ====================================================================== -->

| Field             | Value                                     |
| ----------------- | ----------------------------------------- |
| **Created**       | January 10, 2026                          |
| **Version**       | 1.0 - Initial                             |
| **Version Notes** | Baseline documentation of vets management |

<!-- END DOCUMENT METADATA ================================================ -->

---

## Overview

This document describes the existing veterinarian management system in the Spring PetClinic ReactJS application. The system manages veterinarians and their specialties with a many-to-many relationship. The frontend displays a read-only list of veterinarians.

---

## Business Requirements

### Veterinarian Management

- System maintains a list of veterinarians
- Users can view all veterinarians and their specialties
- Administrators can add, update, and delete veterinarians via API
- Each veterinarian can have zero or more specialties

### Specialty Data

- Specialties are predefined reference data
- Specialties include: radiology, surgery, dentistry
- Vets without specialties are listed as "none"

---

## Technical Requirements

### Database Schema

**Note**: This application does not use a database migration framework (no Flyway or Liquibase). Schema changes are managed via plain SQL scripts.

#### Vets Table

```sql
CREATE TABLE vets (
  id         INTEGER IDENTITY PRIMARY KEY,
  first_name VARCHAR(30),
  last_name  VARCHAR(30)
);

CREATE INDEX vets_last_name ON vets (last_name);
```

| Column       | Type        | Constraints           | Description           |
| ------------ | ----------- | --------------------- | --------------------- |
| `id`         | INTEGER     | PRIMARY KEY, IDENTITY | Auto-generated vet ID |
| `first_name` | VARCHAR(30) |                       | Vet's first name      |
| `last_name`  | VARCHAR(30) |                       | Vet's last name       |

#### Specialties Table

```sql
CREATE TABLE specialties (
  id   INTEGER IDENTITY PRIMARY KEY,
  name VARCHAR(80)
);

CREATE INDEX specialties_name ON specialties (name);
```

| Column | Type        | Constraints           | Description                 |
| ------ | ----------- | --------------------- | --------------------------- |
| `id`   | INTEGER     | PRIMARY KEY, IDENTITY | Auto-generated specialty ID |
| `name` | VARCHAR(80) |                       | Specialty name              |

#### Vet Specialties Junction Table

```sql
CREATE TABLE vet_specialties (
  vet_id       INTEGER NOT NULL,
  specialty_id INTEGER NOT NULL
);

ALTER TABLE vet_specialties ADD CONSTRAINT fk_vet_specialties_vets
  FOREIGN KEY (vet_id) REFERENCES vets (id);
ALTER TABLE vet_specialties ADD CONSTRAINT fk_vet_specialties_specialties
  FOREIGN KEY (specialty_id) REFERENCES specialties (id);
```

| Column         | Type    | Constraints           | Description            |
| -------------- | ------- | --------------------- | ---------------------- |
| `vet_id`       | INTEGER | FK -> vets(id)        | Reference to vet       |
| `specialty_id` | INTEGER | FK -> specialties(id) | Reference to specialty |

#### Entity Relationships

```
vets (N) >───────< (N) specialties
        vet_specialties
```

#### Seed Data

**Specialties**:

```sql
INSERT INTO specialties VALUES (1, 'radiology');
INSERT INTO specialties VALUES (2, 'surgery');
INSERT INTO specialties VALUES (3, 'dentistry');
```

**Veterinarians** (6 total):

```sql
INSERT INTO vets VALUES (1, 'James', 'Carter');
INSERT INTO vets VALUES (2, 'Helen', 'Leary');
INSERT INTO vets VALUES (3, 'Linda', 'Douglas');
INSERT INTO vets VALUES (4, 'Rafael', 'Ortega');
INSERT INTO vets VALUES (5, 'Henry', 'Stevens');
INSERT INTO vets VALUES (6, 'Sharon', 'Jenkins');
```

**Vet-Specialty Assignments**:

```sql
INSERT INTO vet_specialties VALUES (2, 1);  -- Helen Leary: radiology
INSERT INTO vet_specialties VALUES (3, 2);  -- Linda Douglas: surgery
INSERT INTO vet_specialties VALUES (3, 3);  -- Linda Douglas: dentistry
INSERT INTO vet_specialties VALUES (4, 2);  -- Rafael Ortega: surgery
INSERT INTO vet_specialties VALUES (5, 1);  -- Henry Stevens: radiology
-- James Carter and Sharon Jenkins have no specialties
```

---

### Entity Layer (JPA)

#### Entity Hierarchy

```
BaseEntity (id: Integer)
    └── Person (firstName: String, lastName: String)
            └── Vet (specialties: Set<Specialty>)
    └── NamedEntity (name: String)
            └── Specialty
```

#### Person (Abstract)

**File**: `src/main/java/org/springframework/samples/petclinic/model/Person.java`

```java
@MappedSuperclass
public class Person extends BaseEntity {
    @Column(name = "first_name")
    private String firstName;

    @Column(name = "last_name")
    private String lastName;
}
```

#### Vet Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/Vet.java`

```java
@Entity
@Table(name = "vets")
public class Vet extends Person {

    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(name = "vet_specialties",
               joinColumns = @JoinColumn(name = "vet_id"),
               inverseJoinColumns = @JoinColumn(name = "specialty_id"))
    private Set<Specialty> specialties;

    // Helper methods
    public List<Specialty> getSpecialties() { ... }  // Returns sorted list
    public int getNrOfSpecialties() { ... }
    public void addSpecialty(Specialty specialty) { ... }
    public void clearSpecialties() { ... }
}
```

**Relationships**:

- `@ManyToMany` with `Specialty` via `vet_specialties` join table
- Eager fetch for specialties

#### Specialty Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/Specialty.java`

```java
@Entity
@Table(name = "specialties")
public class Specialty extends NamedEntity {
    // Inherits id and name from parent classes
}
```

---

### Repository Layer

#### VetRepository Interface

**File**: `src/main/java/org/springframework/samples/petclinic/repository/VetRepository.java`

```java
public interface VetRepository {
    Collection<Vet> findAll() throws DataAccessException;
    Vet findById(int id) throws DataAccessException;
    void save(Vet vet) throws DataAccessException;
    void delete(Vet vet) throws DataAccessException;
}
```

| Method     | Description      |
| ---------- | ---------------- |
| `findAll`  | Get all vets     |
| `findById` | Get vet by ID    |
| `save`     | Insert or update |
| `delete`   | Remove vet       |

#### SpecialtyRepository Interface

**File**: `src/main/java/org/springframework/samples/petclinic/repository/SpecialtyRepository.java`

```java
public interface SpecialtyRepository {
    Specialty findById(int id) throws DataAccessException;
    Collection<Specialty> findAll() throws DataAccessException;
    void save(Specialty specialty) throws DataAccessException;
    void delete(Specialty specialty) throws DataAccessException;
    List<Specialty> findSpecialtiesByNameIn(Set<String> names);
}
```

---

### Service Layer

Vets are managed through the `ClinicService` facade.

**File**: `src/main/java/org/springframework/samples/petclinic/service/ClinicService.java`

```java
public interface ClinicService {
    Collection<Vet> findAllVets() throws DataAccessException;
    Vet findVetById(int id) throws DataAccessException;
    void saveVet(Vet vet) throws DataAccessException;
    void deleteVet(Vet vet) throws DataAccessException;

    Specialty findSpecialtyById(int specialtyId);
    Collection<Specialty> findAllSpecialties() throws DataAccessException;
    void saveSpecialty(Specialty specialty) throws DataAccessException;
    void deleteSpecialty(Specialty specialty) throws DataAccessException;
    List<Specialty> findSpecialtiesByNameIn(Set<String> names);
}
```

---

### API Endpoints

**Base URL**: `http://localhost:9966/petclinic/api`

**Authorization**: All vet endpoints require `ROLE_VET_ADMIN` when security is enabled.

#### GET /api/vets

Lists all veterinarians with their specialties.

**Response**:

- **200 OK**: Array of vets

```json
[
  {
    "id": 1,
    "firstName": "James",
    "lastName": "Carter",
    "specialties": []
  },
  {
    "id": 2,
    "firstName": "Helen",
    "lastName": "Leary",
    "specialties": [{ "id": 1, "name": "radiology" }]
  }
]
```

- **404 Not Found**: No vets exist

#### GET /api/vets/{vetId}

Retrieves a single veterinarian by ID.

**Response**:

- **200 OK**: Vet object with specialties
- **404 Not Found**: Vet does not exist

#### POST /api/vets

Creates a new veterinarian.

**Request Body**:

```json
{
  "firstName": "Jane",
  "lastName": "Smith",
  "specialties": [{ "name": "surgery" }]
}
```

**Response**:

- **201 Created**: Created vet with Location header

**Note**: Specialties are matched by name to existing specialties.

#### PUT /api/vets/{vetId}

Updates an existing veterinarian.

**Request Body**:

```json
{
  "firstName": "Jane",
  "lastName": "Smith",
  "specialties": [{ "name": "surgery" }, { "name": "dentistry" }]
}
```

**Response**:

- **204 No Content**: Update successful
- **404 Not Found**: Vet does not exist

#### DELETE /api/vets/{vetId}

Deletes a veterinarian.

**Response**:

- **204 No Content**: Delete successful
- **404 Not Found**: Vet does not exist

---

### Specialties API

#### GET /api/specialties

Lists all specialties.

**Response**:

```json
[
  { "id": 1, "name": "radiology" },
  { "id": 2, "name": "surgery" },
  { "id": 3, "name": "dentistry" }
]
```

#### POST /api/specialties

Creates a new specialty.

#### PUT /api/specialties/{specialtyId}

Updates a specialty.

#### DELETE /api/specialties/{specialtyId}

Deletes a specialty.

---

### DTO Mapping

**File**: `src/main/java/org/springframework/samples/petclinic/mapper/VetMapper.java`

```java
@Mapper(uses = SpecialtyMapper.class)
public interface VetMapper {
    Vet toVet(VetDto vetDto);
    Vet toVet(VetFieldsDto vetFieldsDto);
    VetDto toVetDto(Vet vet);
    Collection<VetDto> toVetDtos(Collection<Vet> vets);
}
```

**File**: `src/main/java/org/springframework/samples/petclinic/mapper/SpecialtyMapper.java`

```java
@Mapper
public interface SpecialtyMapper {
    Specialty toSpecialty(SpecialtyDto specialtyDto);
    SpecialtyDto toSpecialtyDto(Specialty specialty);
    List<SpecialtyDto> toSpecialtyDtos(Collection<Specialty> specialties);
    List<Specialty> toSpecialtys(List<SpecialtyDto> specialtiesDtos);
}
```

---

### User Interface

#### Frontend Routes

| Route   | Component | Description            |
| ------- | --------- | ---------------------- |
| `/vets` | VetsPage  | View all veterinarians |

#### Components

**Location**: `client/src/components/vets/`

| Component  | File         | Purpose                    |
| ---------- | ------------ | -------------------------- |
| `VetsPage` | VetsPage.tsx | Displays table of all vets |

#### TypeScript Interfaces

**File**: `client/src/types/index.ts`

```typescript
export interface ISpecialty extends INamedEntity {}

export interface IVet extends INamedEntity {
  firstName: string;
  lastName: string;
  specialties: ISpecialty[];
}
```

#### Component Implementation

**File**: `client/src/components/vets/VetsPage.tsx`

- Fetches vets from `/api/vets` on component mount
- Displays vets in a Bootstrap table
- Shows specialty names or "none" if no specialties
- Read-only display (no edit/delete functionality)

**Table Columns**:

| Column      | Content                         |
| ----------- | ------------------------------- |
| Name        | `{firstName} {lastName}`        |
| Specialties | Comma-separated names or "none" |

#### API Calls

| Action    | Method | Endpoint    |
| --------- | ------ | ----------- |
| List vets | GET    | `/api/vets` |

---

## Implementation Phases

### Phase 1: Database Schema - COMPLETED

**Files**:

- `src/main/resources/db/hsqldb/initDB.sql`
- `src/main/resources/db/hsqldb/populateDB.sql`

### Phase 2: Entity Layer - COMPLETED

**Files**:

- `src/main/java/.../model/Person.java`
- `src/main/java/.../model/Vet.java`
- `src/main/java/.../model/Specialty.java`

### Phase 3: Repository Layer - COMPLETED

**Files**:

- `src/main/java/.../repository/VetRepository.java`
- `src/main/java/.../repository/SpecialtyRepository.java`
- `src/main/java/.../repository/springdatajpa/SpringDataVetRepository.java`

### Phase 4: Service Layer - COMPLETED

**Files**:

- `src/main/java/.../service/ClinicService.java`
- `src/main/java/.../service/ClinicServiceImpl.java`

### Phase 5: REST API - COMPLETED

**Files**:

- `src/main/java/.../rest/controller/VetRestController.java`
- `src/main/java/.../rest/controller/SpecialtyRestController.java`
- `src/main/java/.../mapper/VetMapper.java`
- `src/main/java/.../mapper/SpecialtyMapper.java`

### Phase 6: Frontend - COMPLETED

**Files**:

- `client/src/components/vets/VetsPage.tsx`

---

## Success Criteria

- [x] Vets table exists in database schema
- [x] Specialties table exists with seed data
- [x] Vet_specialties junction table exists
- [x] Vet entity with many-to-many specialty relationship
- [x] Repository with CRUD operations
- [x] REST API endpoints for vets
- [x] REST API endpoints for specialties
- [x] Frontend vets list page
- [ ] Frontend vet management (create/edit/delete - no UI exists)

---

## Dependencies

### Internal Dependencies

- **Person Entity** - Vet extends Person
- **Specialty Entity** - Many-to-many relationship
- **ClinicService** - Shared service facade

---

## Current Status

**Last Updated**: January 10, 2026
**Status**: COMPLETED

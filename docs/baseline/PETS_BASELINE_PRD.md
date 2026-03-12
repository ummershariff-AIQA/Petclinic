# Pets Management - Baseline Technical PRD

<!-- ======================================================================
     DOCUMENT METADATA - DO NOT DELETE OR MODIFY THIS SECTION
     This section must be preserved by all AI agents during updates.
     ====================================================================== -->

| Field             | Value                                     |
| ----------------- | ----------------------------------------- |
| **Created**       | January 10, 2026                          |
| **Version**       | 1.0 - Initial                             |
| **Version Notes** | Baseline documentation of pets management |

<!-- END DOCUMENT METADATA ================================================ -->

---

## Overview

This document describes the existing pet management system in the Spring PetClinic ReactJS application. Pets belong to owners and can have multiple veterinary visits. The system supports CRUD operations for pets and manages pet types as reference data.

---

## Business Requirements

### Pet Management

- Users can add new pets to an owner
- Users can view pet information on the owner detail page
- Users can edit existing pet information
- Administrators can delete pets

### Pet Data

- Each pet has a name and birth date
- Each pet has an associated type (cat, dog, bird, etc.)
- Each pet belongs to exactly one owner
- Pets can have multiple visit records

### Pet Types

- Pet types are predefined reference data
- Types include: cat, dog, lizard, snake, bird, hamster
- Users select from available types when adding/editing pets

---

## Technical Requirements

### Database Schema

**Note**: This application does not use a database migration framework (no Flyway or Liquibase). Schema changes are managed via plain SQL scripts.

#### Pets Table

```sql
CREATE TABLE pets (
  id         INTEGER IDENTITY PRIMARY KEY,
  name       VARCHAR(30),
  birth_date DATE,
  type_id    INTEGER NOT NULL,
  owner_id   INTEGER NOT NULL
);

ALTER TABLE pets ADD CONSTRAINT fk_pets_owners
  FOREIGN KEY (owner_id) REFERENCES owners (id);
ALTER TABLE pets ADD CONSTRAINT fk_pets_types
  FOREIGN KEY (type_id) REFERENCES types (id);

CREATE INDEX pets_name ON pets (name);
```

| Column       | Type        | Constraints           | Description           |
| ------------ | ----------- | --------------------- | --------------------- |
| `id`         | INTEGER     | PRIMARY KEY, IDENTITY | Auto-generated pet ID |
| `name`       | VARCHAR(30) |                       | Pet's name            |
| `birth_date` | DATE        |                       | Pet's birth date      |
| `type_id`    | INTEGER     | FK -> types(id)       | Reference to pet type |
| `owner_id`   | INTEGER     | FK -> owners(id)      | Reference to owner    |

#### Types Table (Pet Types)

```sql
CREATE TABLE types (
  id   INTEGER IDENTITY PRIMARY KEY,
  name VARCHAR(80)
);

CREATE INDEX types_name ON types (name);
```

| Column | Type        | Constraints           | Description            |
| ------ | ----------- | --------------------- | ---------------------- |
| `id`   | INTEGER     | PRIMARY KEY, IDENTITY | Auto-generated type ID |
| `name` | VARCHAR(80) |                       | Pet type name          |

#### Entity Relationships

```
owners (1) ─────< (N) pets (N) >───── (1) types
           owner_id         type_id
                │
                │ (1)
                ▼
           (N) visits
              pet_id
```

#### Seed Data

**Pet Types**:

```sql
INSERT INTO types VALUES (1, 'cat');
INSERT INTO types VALUES (2, 'dog');
INSERT INTO types VALUES (3, 'lizard');
INSERT INTO types VALUES (4, 'snake');
INSERT INTO types VALUES (5, 'bird');
INSERT INTO types VALUES (6, 'hamster');
```

**Pets** (13 total):

```sql
INSERT INTO pets VALUES (1, 'Leo', '2010-09-07', 1, 1);
INSERT INTO pets VALUES (2, 'Basil', '2012-08-06', 6, 2);
INSERT INTO pets VALUES (3, 'Rosy', '2011-04-17', 2, 3);
-- ... (10 more pets)
```

---

### Entity Layer (JPA)

#### Entity Hierarchy

```
BaseEntity (id: Integer)
    └── NamedEntity (name: String)
            ├── Pet (birthDate, type, owner, visits)
            └── PetType
```

#### NamedEntity

**File**: `src/main/java/org/springframework/samples/petclinic/model/NamedEntity.java`

```java
@MappedSuperclass
public class NamedEntity extends BaseEntity {
    @Column(name = "name")
    private String name;
}
```

#### Pet Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/Pet.java`

```java
@Entity
@Table(name = "pets")
public class Pet extends NamedEntity {

    @Column(name = "birth_date", columnDefinition = "DATE")
    private LocalDate birthDate;

    @ManyToOne
    @JoinColumn(name = "type_id")
    private PetType type;

    @ManyToOne
    @JoinColumn(name = "owner_id")
    private Owner owner;

    @OneToMany(cascade = CascadeType.ALL, mappedBy = "pet", fetch = FetchType.EAGER)
    private Set<Visit> visits;

    // Helper methods
    public List<Visit> getVisits() { ... }  // Returns sorted list
    public void addVisit(Visit visit) { ... }
}
```

**Relationships**:

- `@ManyToOne` with `type` - Pet type reference
- `@ManyToOne` with `owner` - Owner reference
- `@OneToMany` with `visits` - Eager fetch, cascade all

#### PetType Entity

**File**: `src/main/java/org/springframework/samples/petclinic/model/PetType.java`

```java
@Entity
@Table(name = "types")
public class PetType extends NamedEntity {
    // Inherits id and name from parent classes
}
```

---

### Repository Layer

#### PetRepository Interface

**File**: `src/main/java/org/springframework/samples/petclinic/repository/PetRepository.java`

```java
public interface PetRepository {
    List<PetType> findPetTypes() throws DataAccessException;
    Pet findById(int id) throws DataAccessException;
    void save(Pet pet) throws DataAccessException;
    Collection<Pet> findAll() throws DataAccessException;
    void delete(Pet pet) throws DataAccessException;
}
```

| Method         | Description                  |
| -------------- | ---------------------------- |
| `findPetTypes` | Get all pet types            |
| `findById`     | Get pet by ID                |
| `save`         | Insert or update pet         |
| `findAll`      | Get all pets                 |
| `delete`       | Remove pet (cascades visits) |

---

### Service Layer

Pets are managed through the `ClinicService` facade.

**File**: `src/main/java/org/springframework/samples/petclinic/service/ClinicService.java`

```java
public interface ClinicService {
    Pet findPetById(int id) throws DataAccessException;
    Collection<Pet> findAllPets() throws DataAccessException;
    void savePet(Pet pet) throws DataAccessException;
    void deletePet(Pet pet) throws DataAccessException;

    PetType findPetTypeById(int petTypeId);
    Collection<PetType> findAllPetTypes() throws DataAccessException;
    Collection<PetType> findPetTypes() throws DataAccessException;
    PetType findPetTypeByName(String name) throws DataAccessException;
}
```

---

### API Endpoints

**Base URL**: `http://localhost:9966/petclinic/api`

**Authorization**: All pet endpoints require `ROLE_OWNER_ADMIN` when security is enabled.

#### GET /api/pets

Lists all pets.

**Response**:

- **200 OK**: Array of pets

```json
[
  {
    "id": 1,
    "name": "Leo",
    "birthDate": "2010-09-07",
    "type": { "id": 1, "name": "cat" },
    "ownerId": 1,
    "visits": []
  }
]
```

- **404 Not Found**: No pets exist

#### GET /api/pets/{petId}

Retrieves a single pet by ID.

**Response**:

- **200 OK**: Pet object
- **404 Not Found**: Pet does not exist

#### POST /api/pets

Creates a new pet (standalone, without owner context).

**Request Body**:

```json
{
  "name": "Fluffy",
  "birthDate": "2020-01-15",
  "type": { "id": 1, "name": "cat" },
  "ownerId": 1
}
```

**Response**:

- **200 OK**: Created pet object

#### PUT /api/pets/{petId}

Updates an existing pet.

**Request Body**:

```json
{
  "name": "Fluffy",
  "birthDate": "2020-01-15",
  "type": { "id": 2, "name": "dog" }
}
```

**Response**:

- **204 No Content**: Update successful
- **404 Not Found**: Pet does not exist

#### DELETE /api/pets/{petId}

Deletes a pet and all associated visits.

**Response**:

- **204 No Content**: Delete successful
- **404 Not Found**: Pet does not exist

#### POST /api/owners/{ownerId}/pets

Creates a new pet for a specific owner (via OwnerRestController).

**Request Body**:

```json
{
  "name": "Buddy",
  "birthDate": "2019-06-20",
  "type": { "name": "dog" }
}
```

**Response**:

- **201 Created**: Created pet with Location header

---

### Pet Types API

#### GET /api/pettypes

Lists all available pet types.

**Response**:

```json
[
  { "id": 1, "name": "cat" },
  { "id": 2, "name": "dog" },
  { "id": 3, "name": "lizard" },
  { "id": 4, "name": "snake" },
  { "id": 5, "name": "bird" },
  { "id": 6, "name": "hamster" }
]
```

---

### DTO Mapping

**File**: `src/main/java/org/springframework/samples/petclinic/mapper/PetMapper.java`

```java
@Mapper
public interface PetMapper {
    @Mapping(source = "owner.id", target = "ownerId")
    PetDto toPetDto(Pet pet);

    Collection<PetDto> toPetsDto(Collection<Pet> pets);
    Pet toPet(PetDto petDto);
    Pet toPet(PetFieldsDto petFieldsDto);
    PetTypeDto toPetTypeDto(PetType petType);
    PetType toPetType(PetTypeDto petTypeDto);
    Collection<PetTypeDto> toPetTypeDtos(Collection<PetType> petTypes);
}
```

---

### User Interface

#### Frontend Routes

| Route                               | Component   | Description   |
| ----------------------------------- | ----------- | ------------- |
| `/owners/:ownerId/pets/new`         | NewPetPage  | Add pet form  |
| `/owners/:ownerId/pets/:petId/edit` | EditPetPage | Edit pet form |

**Note**: Pets are displayed on the owner detail page (`/owners/:ownerId`) via PetsTable component.

#### Components

**Location**: `client/src/components/pets/`

| Component              | File                    | Purpose               |
| ---------------------- | ----------------------- | --------------------- |
| `NewPetPage`           | NewPetPage.tsx          | Wrapper for add form  |
| `EditPetPage`          | EditPetPage.tsx         | Wrapper for edit form |
| `PetEditor`            | PetEditor.tsx           | Shared pet form       |
| `LoadingPanel`         | LoadingPanel.tsx        | Loading state display |
| `createPetEditorModel` | createPetEditorModel.ts | Form model creator    |

**Location**: `client/src/components/owners/`

| Component   | File          | Purpose                     |
| ----------- | ------------- | --------------------------- |
| `PetsTable` | PetsTable.tsx | Displays owner's pets table |

#### TypeScript Interfaces

**File**: `client/src/types/index.ts`

```typescript
export interface IPetType extends INamedEntity {}

export type IPetTypeId = number;

export interface IPet extends INamedEntity {
  birthDate: Date;
  type: IPetType;
  visits: IVisit[];
}

export interface IEditablePet extends INamedEntity {
  birthDate?: string;
  typeId?: IPetTypeId;
}

export interface IPetRequest {
  name: string;
  birthDate?: string;
  typeId: IPetTypeId;
}
```

#### Form Fields

**File**: `client/src/components/pets/PetEditor.tsx`

| Field     | Type        | Description           |
| --------- | ----------- | --------------------- |
| name      | Text Input  | Pet's name            |
| birthDate | DateInput   | Pet's birth date      |
| typeId    | SelectInput | Dropdown of pet types |

#### API Calls

| Action     | Method | Endpoint                             |
| ---------- | ------ | ------------------------------------ |
| Load types | GET    | `/api/pettypes`                      |
| Create pet | POST   | `/api/owners/{ownerId}/pets`         |
| Update pet | PUT    | `/api/owners/{ownerId}/pets/{petId}` |

---

## Implementation Phases

### Phase 1: Database Schema - COMPLETED

**Files**:

- `src/main/resources/db/hsqldb/initDB.sql`
- `src/main/resources/db/hsqldb/populateDB.sql`

### Phase 2: Entity Layer - COMPLETED

**Files**:

- `src/main/java/.../model/NamedEntity.java`
- `src/main/java/.../model/Pet.java`
- `src/main/java/.../model/PetType.java`

### Phase 3: Repository Layer - COMPLETED

**Files**:

- `src/main/java/.../repository/PetRepository.java`
- `src/main/java/.../repository/PetTypeRepository.java`
- `src/main/java/.../repository/springdatajpa/SpringDataPetRepository.java`

### Phase 4: Service Layer - COMPLETED

**Files**:

- `src/main/java/.../service/ClinicService.java`
- `src/main/java/.../service/ClinicServiceImpl.java`

### Phase 5: REST API - COMPLETED

**Files**:

- `src/main/java/.../rest/controller/PetRestController.java`
- `src/main/java/.../rest/controller/PetTypeRestController.java`
- `src/main/java/.../mapper/PetMapper.java`
- `src/main/java/.../mapper/PetTypeMapper.java`

### Phase 6: Frontend - COMPLETED

**Files**:

- `client/src/components/pets/*.tsx`
- `client/src/components/owners/PetsTable.tsx`

---

## Success Criteria

- [x] Pets table exists in database schema
- [x] Types table exists with seed data
- [x] Pet entity with relationships to Owner and PetType
- [x] Repository with CRUD operations
- [x] REST API endpoints for pets
- [x] REST API endpoints for pet types
- [x] Frontend add pet form
- [x] Frontend edit pet form
- [x] Pet types dropdown populated
- [ ] Delete pet from frontend (no UI button exists)

---

## Dependencies

### Internal Dependencies

- **Owner Entity** - Pet belongs to owner
- **Visit Entity** - Pet has many visits
- **PetType Entity** - Pet has one type
- **ClinicService** - Shared service facade

---

## Current Status

**Last Updated**: January 10, 2026
**Status**: COMPLETED
